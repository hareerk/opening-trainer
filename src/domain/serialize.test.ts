import { describe, expect, it } from 'vitest';
import { decodeState, EMPTY_STATE, encodeState, MAX_ATTEMPTS, type StoredState } from './serialize';
import { fsrsScheduler } from './fsrs';
import { DAY_MS } from './scheduler';

const newCard = (key: string, now: number) => fsrsScheduler.newCard(key, now);

const state: StoredState = {
  customRepertoires: [{ id: 'c1', name: 'Mine', side: 'b', pgn: '1. e4 c5' }],
  cards: { k: newCard('k', 1000) },
  attempts: [{ at: 1, positionKey: 'k', firstTry: true }],
  selectedId: 'c1',
  mistakes: {},
  mistakeCards: {},
};

describe('serialize', () => {
  it('round-trips', () => {
    const r = decodeState(encodeState(state));
    expect(r).toEqual({ ok: true, value: state });
  });

  it('round-trips the empty state', () => {
    expect(decodeState(encodeState(EMPTY_STATE))).toEqual({ ok: true, value: EMPTY_STATE });
  });

  it('rejects invalid JSON, wrong shapes and other versions', () => {
    expect(decodeState('{oops').ok).toBe(false);
    expect(decodeState('[]').ok).toBe(false);
    expect(decodeState('{"version":99}').ok).toBe(false);
    expect(decodeState('{"version":0}').ok).toBe(false);
  });

  it('drops malformed records but keeps good ones', () => {
    const json = JSON.stringify({
      version: 2,
      customRepertoires: [{ id: 1 }, state.customRepertoires[0]],
      cards: { k: state.cards.k, bad: { positionKey: 'bad' }, other: { ...state.cards.k, positionKey: 'mismatch' } },
      attempts: [{ at: 'x' }, state.attempts[0]],
    });
    const r = decodeState(json);
    expect(r.ok && r.value.customRepertoires).toHaveLength(1);
    expect(r.ok && Object.keys(r.value.cards)).toEqual(['k']);
    expect(r.ok && r.value.attempts).toHaveLength(1);
  });

  it('keeps only the most recent attempts', () => {
    const many = Array.from({ length: MAX_ATTEMPTS + 50 }, (_, i) => ({ at: i, positionKey: 'k', firstTry: true }));
    const r = decodeState(encodeState({ ...state, attempts: many }));
    expect(r.ok && r.value.attempts).toHaveLength(MAX_ATTEMPTS);
    expect(r.ok && r.value.attempts[0].at).toBe(50);
  });
});

describe('migration from the SM-2 store (version 1)', () => {
  const T = Date.UTC(2026, 0, 10);
  const v1 = (cards: Record<string, unknown>) =>
    JSON.stringify({ version: 1, customRepertoires: [], attempts: [], selectedId: 'x', cards });
  const sm2 = (key: string, o: Record<string, number>) => ({
    positionKey: key,
    intervalDays: 6,
    easeFactor: 2.5,
    repetitions: 2,
    lapses: 0,
    dueAt: T + 2 * DAY_MS,
    ...o,
  });

  it('keeps due dates, lapses and review counts, and derives FSRS state', () => {
    const r = decodeState(v1({ a: sm2('a', {}) }));
    if (!r.ok) throw new Error(r.error);
    expect(r.value.cards.a).toMatchObject({ positionKey: 'a', reps: 2, lapses: 0, dueAt: T + 2 * DAY_MS, stability: 6 });
    expect(r.value.cards.a.lastReviewAt).toBe(T + 2 * DAY_MS - 6 * DAY_MS);
    expect(r.value.cards.a.difficulty).toBeCloseTo(5, 5);
    expect(r.value.selectedId).toBe('x');
  });

  it('maps a low ease to high difficulty and a high ease to low difficulty, within 1..10', () => {
    const r = decodeState(v1({ hard: sm2('hard', { easeFactor: 1.3 }), easy: sm2('easy', { easeFactor: 3.5 }), floor: sm2('floor', { easeFactor: -4 }) }));
    if (!r.ok) throw new Error(r.error);
    const { hard, easy, floor } = r.value.cards;
    expect(hard.difficulty).toBeGreaterThan(easy.difficulty);
    for (const c of [hard, easy, floor]) {
      expect(c.difficulty).toBeGreaterThanOrEqual(1);
      expect(c.difficulty).toBeLessThanOrEqual(10);
    }
  });

  it('drops cards that were never reviewed so they come back as new', () => {
    const r = decodeState(v1({ n: sm2('n', { repetitions: 0, lapses: 0, intervalDays: 0 }) }));
    expect(r.ok && r.value.cards).toEqual({});
  });

  it('turns a lapsed card with no interval into a due learning card with minimum stability', () => {
    const r = decodeState(v1({ l: sm2('l', { repetitions: 0, lapses: 2, intervalDays: 0, dueAt: T }) }));
    if (!r.ok) throw new Error(r.error);
    expect(r.value.cards.l.stability).toBeGreaterThan(0);
    expect(r.value.cards.l.lapses).toBe(2);
    expect(fsrsScheduler.masteryOf(r.value.cards.l)).toBe('learning');
    expect(fsrsScheduler.isDue(r.value.cards.l, T)).toBe(true);
  });

  it('keeps a long-interval card mastered', () => {
    const r = decodeState(v1({ m: sm2('m', { intervalDays: 40, repetitions: 6 }) }));
    if (!r.ok) throw new Error(r.error);
    expect(fsrsScheduler.masteryOf(r.value.cards.m)).toBe('mastered');
  });

  it('drops garbage SM-2 records and re-encodes as version 2', () => {
    const r = decodeState(v1({ a: sm2('a', {}), junk: { positionKey: 'junk' }, wrongKey: sm2('other', {}) }));
    if (!r.ok) throw new Error(r.error);
    expect(Object.keys(r.value.cards)).toEqual(['a']);
    expect(JSON.parse(encodeState(r.value)).version).toBe(2);
    const again = decodeState(encodeState(r.value));
    expect(again).toEqual({ ok: true, value: r.value });
  });
});

describe('mistake deck persistence', () => {
  const item = { key: 'k', side: 'w', bestUci: 'e2e4', bestSan: 'e4', playedSan: 'a3', lossCp: 200, cls: 'mistake', addedAt: 5 } as const;

  it('round-trips the deck and its cards', () => {
    const full: StoredState = { ...state, mistakes: { k: item }, mistakeCards: { k: newCard('k', 1000) } };
    expect(decodeState(encodeState(full))).toEqual({ ok: true, value: full });
  });

  it('reads older saves that have no deck as empty', () => {
    const r = decodeState(JSON.stringify({ version: 2, cards: {}, attempts: [] }));
    expect(r.ok && r.value.mistakes).toEqual({});
    expect(r.ok && r.value.mistakeCards).toEqual({});
  });

  it('drops malformed or mismatched deck records', () => {
    const json = JSON.stringify({
      version: 2,
      mistakes: { k: item, bad: { key: 'bad' }, other: { ...item, key: 'mismatch' }, cls: { ...item, key: 'cls', cls: 'best' } },
      mistakeCards: { k: newCard('k', 1), junk: 5 },
    });
    const r = decodeState(json);
    expect(r.ok && Object.keys(r.value.mistakes)).toEqual(['k']);
    expect(r.ok && Object.keys(r.value.mistakeCards)).toEqual(['k']);
  });
});
