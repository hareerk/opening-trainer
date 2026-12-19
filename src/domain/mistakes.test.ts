import { describe, expect, it } from 'vitest';
import { fsrsScheduler as scheduler } from './fsrs';
import { addToDeck, dueMistakes, fenOf, isBestMove, mistakesFromReview, removeFromDeck } from './mistakes';
import type { MistakeItem } from './mistakes';
import type { AnalysedMove, GameReview, MoveClass } from './review';
import { DAY_MS } from './scheduler';
import { START_FEN } from './fen';

const NOW = Date.UTC(2026, 0, 10);

function analysed(over: Partial<AnalysedMove> & { cls: MoveClass }): AnalysedMove {
  return {
    ply: 1,
    san: 'a3',
    uci: 'a2a3',
    fenBefore: START_FEN,
    fenAfter: START_FEN,
    bestUci: 'e2e4',
    bestSan: 'e4',
    evalBest: { kind: 'cp', value: 30 },
    evalPlayed: { kind: 'cp', value: -200 },
    lossCp: 230,
    drop: 0.25,
    ...over,
  };
}

const review = (moves: AnalysedMove[]): GameReview => ({
  moves,
  flagged: moves.filter((m) => ['inaccuracy', 'mistake', 'blunder'].includes(m.cls)),
  counts: { best: 0, good: 0, inaccuracy: 0, mistake: 0, blunder: 0 },
});

describe('mistakesFromReview', () => {
  it('keeps mistakes and blunders, not inaccuracies, and records the position and the better move', () => {
    const items = mistakesFromReview(
      review([analysed({ cls: 'blunder' }), analysed({ cls: 'inaccuracy', ply: 3 }), analysed({ cls: 'mistake', ply: 5, fenBefore: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1' })]),
      NOW,
    );
    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({ key: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -', side: 'w', bestUci: 'e2e4', bestSan: 'e4', playedSan: 'a3', cls: 'blunder', addedAt: NOW });
    expect(items[1].side).toBe('b');
  });

  it('skips a mistake that has no known best move', () => {
    expect(mistakesFromReview(review([analysed({ cls: 'mistake', bestUci: null, bestSan: null })]), NOW)).toEqual([]);
  });

  it('turns an item back into a full FEN the board can load', () => {
    const [item] = mistakesFromReview(review([analysed({ cls: 'blunder' })]), NOW);
    expect(fenOf(item)).toBe(`${item.key} 0 1`);
  });
});

describe('deck', () => {
  const item = (over: Partial<MistakeItem> = {}): MistakeItem => ({
    key: 'k1',
    side: 'w',
    bestUci: 'e2e4',
    bestSan: 'e4',
    playedSan: 'a3',
    lossCp: 200,
    cls: 'mistake',
    addedAt: NOW,
    ...over,
  });

  it('adds new positions and merges repeats, keeping when it was first added but the newest advice', () => {
    const deck = addToDeck({}, [item(), item({ key: 'k2' })]);
    expect(Object.keys(deck).sort()).toEqual(['k1', 'k2']);
    const merged = addToDeck(deck, [item({ bestUci: 'd2d4', bestSan: 'd4', addedAt: NOW + 5 })]);
    expect(merged.k1).toMatchObject({ bestUci: 'd2d4', addedAt: NOW });
    expect(deck.k1.bestUci).toBe('e2e4'); // the original deck is untouched
  });

  it('removes an item without touching the original', () => {
    const deck = addToDeck({}, [item()]);
    expect(removeFromDeck(deck, 'k1')).toEqual({});
    expect(Object.keys(deck)).toEqual(['k1']);
  });

  it('lists what is due: new items now, scheduled ones when their date comes, oldest first', () => {
    const deck = addToDeck({}, [item({ key: 'a', addedAt: NOW - 3 }), item({ key: 'b', addedAt: NOW - 5 }), item({ key: 'c' })]);
    const reviewed = scheduler.review(scheduler.newCard('c', NOW - DAY_MS), 'good', NOW - DAY_MS);
    const cards = { c: { ...reviewed, dueAt: NOW + DAY_MS } };
    expect(dueMistakes(deck, cards, NOW, scheduler).map((i) => i.key)).toEqual(['b', 'a']);
    expect(dueMistakes(deck, cards, NOW + 2 * DAY_MS, scheduler).map((i) => i.key)).toEqual(['b', 'a', 'c']);
  });

  it('can be limited to a set of positions (just this game\'s mistakes)', () => {
    const deck = addToDeck({}, [item({ key: 'a' }), item({ key: 'b' })]);
    expect(dueMistakes(deck, {}, NOW, scheduler, new Set(['b'])).map((i) => i.key)).toEqual(['b']);
  });

  it('accepts only the engine\'s move', () => {
    expect(isBestMove(item(), 'e2e4')).toBe(true);
    expect(isBestMove(item(), 'd2d4')).toBe(false);
  });
});
