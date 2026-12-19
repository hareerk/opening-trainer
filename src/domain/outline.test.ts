import { describe, expect, it } from 'vitest';
import { fsrsScheduler as scheduler } from './fsrs';
import { buildOutline, cardStatus } from './outline';
import type { OutlineRow } from './outline';
import { parsePgn } from './pgn';
import { userPositions } from './repertoire';
import { DAY_MS } from './scheduler';
import type { CardMap, Repertoire, Side } from './types';

const NOW = Date.UTC(2026, 0, 10, 9);

function rep(pgn: string, side: Side = 'w'): Repertoire {
  const r = parsePgn(pgn, side, 'T');
  if (!r.ok) throw new Error(r.error.message);
  return r.value;
}

const reviewed = (key: string) => scheduler.review(scheduler.newCard(key, NOW - 30 * DAY_MS), 'good', NOW - 30 * DAY_MS);
const sans = (rows: OutlineRow[]) => rows.map((r) => r.san);

describe('buildOutline layout', () => {
  const r = rep('1. e4 e5 (1... c5 2. Nf3) 2. Nf3 Nc6 *');

  it('lists moves depth-first in authored order with their depth', () => {
    const rows = buildOutline(r, {}, scheduler, NOW);
    expect(sans(rows)).toEqual(['e4', 'e5', 'Nf3', 'Nc6', 'c5', 'Nf3']);
    expect(rows.map((x) => x.depth)).toEqual([0, 1, 2, 3, 1, 2]);
  });

  it('labels white moves "1." and black moves "1..."', () => {
    const rows = buildOutline(r, {}, scheduler, NOW);
    expect(rows.map((x) => x.label)).toEqual(['1.', '1...', '2.', '2...', '1...', '2.']);
  });

  it('numbers moves from a black-to-move start position', () => {
    const b = rep('[FEN "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1"]\n\n1... e5 2. Nf3 *', 'b');
    expect(buildOutline(b, {}, scheduler, NOW).map((x) => x.label)).toEqual(['1...', '2.']);
  });

  it('gives each row the path of moves that reaches it', () => {
    for (const row of buildOutline(r, {}, scheduler, NOW)) {
      expect(row.path).toHaveLength(row.depth + 1);
      expect(row.path[row.path.length - 1].nextFen).toBe(row.node.nextFen);
    }
  });

  it('is empty for a repertoire with no moves reachable', () => {
    expect(buildOutline({ ...r, movesByFen: {} }, {}, scheduler, NOW)).toEqual([]);
  });
});

describe('cardStatus', () => {
  it('is new without a card or reviews, due once past dueAt, otherwise learning or mastered', () => {
    expect(cardStatus(undefined, scheduler, NOW)).toBe('new');
    expect(cardStatus(scheduler.newCard('k', NOW), scheduler, NOW)).toBe('new');
    const learning = { ...reviewed('k'), dueAt: NOW + DAY_MS };
    expect(cardStatus(learning, scheduler, NOW)).toBe('learning');
    expect(cardStatus({ ...learning, dueAt: NOW }, scheduler, NOW)).toBe('due');
    expect(cardStatus({ ...learning, stability: 30 }, scheduler, NOW)).toBe('mastered');
    expect(cardStatus({ ...learning, stability: 30, dueAt: NOW - 1 }, scheduler, NOW)).toBe('due');
  });
});

describe('buildOutline colour coding', () => {
  const r = rep('1. e4 e5 2. Nf3 Nc6 3. Bb5 *');
  const [k1, k2, k3] = userPositions(r);

  it('colours only the user\'s moves, by the card of the position they answer', () => {
    const cards: CardMap = {
      [k1]: { ...reviewed(k1), stability: 40, dueAt: NOW + 20 * DAY_MS },
      [k2]: { ...reviewed(k2), dueAt: NOW + 2 * DAY_MS },
      [k3]: { ...reviewed(k3), dueAt: NOW - DAY_MS },
    };
    const rows = buildOutline(r, cards, scheduler, NOW);
    expect(rows.map((x) => x.status)).toEqual(['mastered', null, 'learning', null, 'due']);
  });

  it('shows every user move as new when nothing has been reviewed', () => {
    expect(buildOutline(r, {}, scheduler, NOW).map((x) => x.status)).toEqual(['new', null, 'new', null, 'new']);
  });
});

describe('transposition detection', () => {
  const T = rep('1. Nf3 d5 2. d4 *\n\n1. d4 d5 2. Nf3 *');

  it('flags both move orders that reach the same normalized position', () => {
    const rows = buildOutline(T, {}, scheduler, NOW);
    const arrivals = rows.filter((x) => x.transposition);
    expect(arrivals.map((x) => x.san).sort()).toEqual(['Nf3', 'd4']);
    expect(arrivals.every((x) => x.depth === 2)).toBe(true);
  });

  it('expands the position once and marks the later arrival as repeated, pointing at the other order', () => {
    const rows = buildOutline(T, {}, scheduler, NOW);
    const [first, second] = rows.filter((x) => x.transposition);
    expect(first.repeated).toBe(false);
    expect(second.repeated).toBe(true);
    expect(first.transposition?.alsoVia).toContain('d4');
    expect(second.transposition?.alsoVia).toContain('Nf3');
    expect(second.transposition?.alsoVia).toBe('1. Nf3 d5 2. d4');
  });

  it('does not flag lines that merely share a move or a prefix', () => {
    const rows = buildOutline(rep('1. e4 e5 2. Nf3 Nc6 (2... Nf6) *'), {}, scheduler, NOW);
    expect(rows.some((x) => x.transposition)).toBe(false);
    expect(rows.some((x) => x.repeated)).toBe(false);
  });

  it('survives a position that loops back on itself', () => {
    const loop = rep('1. Nf3 Nf6 2. Ng1 Ng8 3. Nf3 *');
    const rows = buildOutline(loop, {}, scheduler, NOW);
    expect(rows.length).toBeLessThan(10);
    const last = rows[rows.length - 1];
    expect(last.san).toBe('Ng8');
    expect(last.repeated).toBe(true);
    expect(last.transposition?.alsoVia).toBe('the start position');
  });

  it('keeps unique row ids', () => {
    const rows = buildOutline(T, {}, scheduler, NOW);
    expect(new Set(rows.map((x) => x.id)).size).toBe(rows.length);
  });
});

describe('built-in repertoires', () => {
  it('lists every move once per first arrival and finds the English transposition', async () => {
    const { loadBuiltinRepertoires } = await import('./builtins');
    for (const r of loadBuiltinRepertoires()) {
      const rows = buildOutline(r, {}, scheduler, NOW);
      expect(rows.length).toBeGreaterThan(10);
      expect(new Set(rows.map((x) => x.id)).size).toBe(rows.length);
    }
    const english = loadBuiltinRepertoires().find((r) => r.id === 'english-white')!;
    expect(buildOutline(english, {}, scheduler, NOW).some((x) => x.transposition)).toBe(true);
  });
});
