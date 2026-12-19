import { describe, expect, it } from 'vitest';
import { createFsrsScheduler, DEFAULT_PARAMS, fsrsScheduler } from './fsrs';
import { schedulerContract } from './scheduler.contract';
import { DAY_MS } from './scheduler';

schedulerContract('fsrs', () => fsrsScheduler);

const T0 = Date.UTC(2026, 0, 1, 12);
const days = (c: { dueAt: number }, from: number) => (c.dueAt - from) / DAY_MS;

describe('fsrs first review', () => {
  it('uses the initial stability weights: good = 3.173 days, hard ~1, again ~0.4', () => {
    const good = fsrsScheduler.review(fsrsScheduler.newCard('k', T0), 'good', T0);
    expect(good.stability).toBeCloseTo(3.173, 3);
    expect(days(good, T0)).toBe(3);
    const hard = fsrsScheduler.review(fsrsScheduler.newCard('k', T0), 'hard', T0);
    expect(hard.stability).toBeCloseTo(1.18385, 4);
    expect(days(hard, T0)).toBe(1);
    const again = fsrsScheduler.review(fsrsScheduler.newCard('k', T0), 'again', T0);
    expect(again.stability).toBeCloseTo(0.40255, 4);
    expect(again.dueAt).toBe(T0);
    expect(again.lapses).toBe(1);
  });

  it('sets initial difficulty from the grade: again hardest, good easier', () => {
    const d = (g: 'again' | 'hard' | 'good') => fsrsScheduler.review(fsrsScheduler.newCard('k', T0), g, T0).difficulty;
    expect(d('again')).toBeGreaterThan(d('hard'));
    expect(d('hard')).toBeGreaterThan(d('good'));
    expect(d('good')).toBeCloseTo(5.28, 1);
  });
});

describe('fsrs recall curve', () => {
  it('is 90% when exactly one stability has elapsed, 100% at once', () => {
    const c = fsrsScheduler.review(fsrsScheduler.newCard('k', T0), 'good', T0);
    expect(fsrsScheduler.retrievability(c, T0 + c.stability * DAY_MS)).toBeCloseTo(0.9, 5);
    expect(fsrsScheduler.retrievability(c, T0)).toBeCloseTo(1, 5);
  });

  it('honours a different requested retention (higher retention = shorter interval)', () => {
    const strict = createFsrsScheduler({ requestRetention: 0.97 });
    const lax = createFsrsScheduler({ requestRetention: 0.8 });
    const a = strict.review(strict.newCard('k', T0), 'good', T0);
    const b = lax.review(lax.newCard('k', T0), 'good', T0);
    expect(a.dueAt).toBeLessThan(b.dueAt);
  });
});

describe('fsrs later reviews', () => {
  const on = (grades: ('again' | 'hard' | 'good')[]) => {
    let c = fsrsScheduler.newCard('k', T0);
    let now = T0;
    for (const g of grades) {
      c = fsrsScheduler.review(c, g, now);
      now = c.dueAt;
    }
    return c;
  };

  it('grows stability on every on-time good review', () => {
    const a = on(['good']);
    const b = on(['good', 'good']);
    const c = on(['good', 'good', 'good']);
    expect(b.stability).toBeGreaterThan(a.stability);
    expect(c.stability).toBeGreaterThan(b.stability);
  });

  it('hard grows stability less than good, again shrinks it', () => {
    const base = on(['good', 'good']);
    const now = base.dueAt;
    const good = fsrsScheduler.review(base, 'good', now);
    const hard = fsrsScheduler.review(base, 'hard', now);
    const again = fsrsScheduler.review(base, 'again', now);
    expect(hard.stability).toBeGreaterThan(base.stability);
    expect(hard.stability).toBeLessThan(good.stability);
    expect(again.stability).toBeLessThan(base.stability);
  });

  it('keeps difficulty within 1..10 however it is graded', () => {
    let c = fsrsScheduler.newCard('k', T0);
    let now = T0;
    for (let i = 0; i < 40; i++) {
      c = fsrsScheduler.review(c, 'again', now);
      expect(c.difficulty).toBeGreaterThanOrEqual(1);
      expect(c.difficulty).toBeLessThanOrEqual(10);
    }
    for (let i = 0; i < 40; i++) {
      now = Math.max(now, c.dueAt) + DAY_MS;
      c = fsrsScheduler.review(c, 'good', now);
      expect(c.difficulty).toBeGreaterThanOrEqual(1);
      expect(c.difficulty).toBeLessThanOrEqual(10);
    }
  });

  it('a harder card gains less stability from the same review', () => {
    const easy = { ...on(['good', 'good']), difficulty: 2 };
    const hard = { ...easy, difficulty: 9 };
    expect(fsrsScheduler.review(easy, 'good', easy.dueAt).stability).toBeGreaterThan(
      fsrsScheduler.review(hard, 'good', hard.dueAt).stability,
    );
  });

  it('a late good review gains more stability than an on-time one', () => {
    const base = on(['good', 'good']);
    const onTime = fsrsScheduler.review(base, 'good', base.dueAt);
    const late = fsrsScheduler.review(base, 'good', base.dueAt + 10 * DAY_MS);
    expect(late.stability).toBeGreaterThan(onTime.stability);
  });

  it('a lapse never makes stability larger than before and counts once', () => {
    const base = on(['good', 'good', 'good']);
    const lapsed = fsrsScheduler.review(base, 'again', base.dueAt);
    expect(lapsed.stability).toBeLessThanOrEqual(base.stability);
    expect(lapsed.lapses).toBe(1);
    expect(lapsed.dueAt).toBe(base.dueAt);
  });

  it('treats a repeat within the same day with the short-term formula', () => {
    const first = fsrsScheduler.review(fsrsScheduler.newCard('k', T0), 'again', T0);
    const again = fsrsScheduler.review(first, 'good', T0 + 600_000);
    const expected = first.stability * Math.exp(DEFAULT_PARAMS.w[17] * (3 - 3 + DEFAULT_PARAMS.w[18]));
    expect(again.stability).toBeCloseTo(expected, 6);
  });

  it('never schedules a successful review for less than one day', () => {
    let c = fsrsScheduler.review(fsrsScheduler.newCard('k', T0), 'hard', T0);
    expect(c.dueAt - T0).toBeGreaterThanOrEqual(DAY_MS);
    c = fsrsScheduler.review(c, 'good', c.dueAt);
    expect(c.dueAt - c.lastReviewAt).toBeGreaterThanOrEqual(DAY_MS);
  });
});

describe('fsrs mastery', () => {
  it('is new, then learning, then mastered once stability reaches 21 days', () => {
    expect(fsrsScheduler.masteryOf(undefined)).toBe('new');
    const learning = fsrsScheduler.review(fsrsScheduler.newCard('k', T0), 'good', T0);
    expect(fsrsScheduler.masteryOf(learning)).toBe('learning');
    expect(fsrsScheduler.masteryOf({ ...learning, stability: 20.9 })).toBe('learning');
    expect(fsrsScheduler.masteryOf({ ...learning, stability: 21 })).toBe('mastered');
  });

  it('eventually masters a card that is always answered correctly on time', () => {
    let c = fsrsScheduler.newCard('k', T0);
    let now = T0;
    for (let i = 0; i < 10; i++) {
      c = fsrsScheduler.review(c, 'good', now);
      now = c.dueAt;
    }
    expect(fsrsScheduler.masteryOf(c)).toBe('mastered');
  });
});
