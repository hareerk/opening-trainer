import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import { EngineAbortError } from './engine';
import type { EngineScore } from './engine';
import { FakeChessEngine } from './fakeEngine';
import { START_FEN } from './fen';
import { classifyDrop, LOSS_THRESHOLDS, reviewGame, winChance } from './review';
import type { SparringMove } from './sparring';
import type { Side } from './types';

/** Build the SparringMove list for a game, alternating from White. `user` says which side is yours. */
function game(sans: string[], user: Side, startFen = START_FEN): SparringMove[] {
  const chess = new Chess(startFen);
  return sans.map((san, i) => {
    const fenBefore = chess.fen();
    const mover = chess.turn();
    const m = chess.move(san);
    return { ply: i + 1, by: mover === user ? 'you' : 'engine', san: m.san, uci: m.lan, fenBefore, fenAfter: chess.fen() };
  });
}

interface Table {
  [fen: string]: { best?: string; cp?: number; score?: EngineScore };
}

/** An analysis engine driven by a lookup table of FEN → (best move, side-to-move score). */
function tableEngine(table: Table) {
  return new FakeChessEngine({
    pick: (fen) => table[fen]?.best ?? null,
    score: (fen) => table[fen]?.score ?? { kind: 'cp', value: table[fen]?.cp ?? 0 },
  });
}

describe('classification', () => {
  it('maps a winning-chance drop to a class at the documented thresholds', () => {
    expect(classifyDrop(0)).toBe('good');
    expect(classifyDrop(LOSS_THRESHOLDS.inaccuracy - 0.001)).toBe('good');
    expect(classifyDrop(LOSS_THRESHOLDS.inaccuracy)).toBe('inaccuracy');
    expect(classifyDrop(LOSS_THRESHOLDS.mistake)).toBe('mistake');
    expect(classifyDrop(LOSS_THRESHOLDS.blunder)).toBe('blunder');
    expect(classifyDrop(0.9)).toBe('blunder');
  });

  it('has a winning chance of one half when level and bounded by 0 and 1', () => {
    expect(winChance(0)).toBe(0.5);
    expect(winChance(3000)).toBeLessThan(1);
    expect(winChance(-3000)).toBeGreaterThan(0);
    expect(winChance(100)).toBeGreaterThan(winChance(50));
  });
});

describe('reviewGame', () => {
  const moves = game(['e4', 'e5'], 'w');
  const [e4] = moves;

  /** Position after 1.e4 is searched from Black's side; user POV is the negation. */
  const verdict = (best: number, played: number) =>
    reviewGame(
      tableEngine({
        [e4.fenBefore]: { best: 'd2d4', cp: best },
        [e4.fenAfter]: { cp: -played },
      }),
      moves,
      'w',
      { movetimeMs: 50 },
    ).then((r) => r.moves[0]);

  it('does not analyse again when you played the engine\'s move', async () => {
    const engine = tableEngine({ [e4.fenBefore]: { best: 'e2e4', cp: 30 } });
    const r = await reviewGame(engine, moves, 'w', { movetimeMs: 50 });
    expect(r.moves[0]).toMatchObject({ cls: 'best', lossCp: 0, drop: 0, bestUci: 'e2e4', bestSan: 'e4' });
    expect(engine.calls).toHaveLength(1);
  });

  it('calls a small slip an inaccuracy, a bigger one a mistake, a collapse a blunder', async () => {
    expect((await verdict(100, 100)).cls).toBe('good');
    expect((await verdict(100, 60)).cls).toBe('good');
    expect((await verdict(100, 20)).cls).toBe('inaccuracy');
    expect((await verdict(100, -20)).cls).toBe('mistake');
    expect((await verdict(100, -300)).cls).toBe('blunder');
  });

  it('records both evaluations from your point of view and the centipawns lost', async () => {
    const a = await verdict(100, -100);
    expect(a.evalBest).toEqual({ kind: 'cp', value: 100 });
    expect(a.evalPlayed).toEqual({ kind: 'cp', value: -100 });
    expect(a.lossCp).toBe(200);
    expect(a.bestSan).toBe('d4');
    expect(a.san).toBe('e4');
  });

  it('does not call it a blunder to give up a won position that is still won', async () => {
    const mate = await reviewGame(
      tableEngine({ [e4.fenBefore]: { best: 'd2d4', score: { kind: 'mate', value: 3 } }, [e4.fenAfter]: { cp: -900 } }),
      moves,
      'w',
      { movetimeMs: 50 },
    );
    expect(mate.moves[0].cls).toBe('good');
    expect(mate.moves[0].lossCp).toBeLessThanOrEqual(1500);
  });

  it('only reviews your own moves, for either colour', async () => {
    const asBlack = game(['e4', 'e5', 'Nf3'], 'b');
    const r = await reviewGame(tableEngine({}), asBlack, 'b', { movetimeMs: 10 });
    expect(r.moves.map((m) => m.san)).toEqual(['e5']);
  });

  it('reads Black\'s scores from Black\'s side', async () => {
    const g = game(['e4', 'e5'], 'b');
    const e5 = g[1];
    const r = await reviewGame(
      tableEngine({ [e5.fenBefore]: { best: 'c7c5', cp: 40 }, [e5.fenAfter]: { cp: -10 } }),
      g,
      'b',
      { movetimeMs: 10 },
    );
    // Before: Black to move, +40 for Black. After e5: White to move, White is at -10, so Black is at +10.
    expect(r.moves[0].evalBest).toEqual({ kind: 'cp', value: 40 });
    expect(r.moves[0].evalPlayed).toEqual({ kind: 'cp', value: 10 });
    expect(r.moves[0].lossCp).toBe(30);
  });

  it('treats a move that ends the game as fine without asking the engine about the final position', async () => {
    const mating = game(['f3', 'e5', 'g4', 'Qh4#'], 'b');
    const last = mating[3];
    const engine = tableEngine({ [last.fenBefore]: { best: 'd8h4', cp: 9000 } });
    const r = await reviewGame(engine, mating, 'b', { movetimeMs: 10 });
    expect(r.moves[r.moves.length - 1]).toMatchObject({ san: 'Qh4#', cls: 'best' });
    expect(engine.calls.some((c) => c.fen === last.fenAfter)).toBe(false);
  });

  it('flags only the inaccuracies, mistakes and blunders, in game order, and counts every class', async () => {
    const g = game(['e4', 'e5', 'Nf3', 'Nc6'], 'w');
    const [m1, , m3] = g;
    const r = await reviewGame(
      tableEngine({
        [m1.fenBefore]: { best: 'e2e4', cp: 30 },
        [m3.fenBefore]: { best: 'b1c3', cp: 30 },
        [m3.fenAfter]: { cp: 400 },
      }),
      g,
      'w',
      { movetimeMs: 10 },
    );
    expect(r.counts).toEqual({ best: 1, good: 0, inaccuracy: 0, mistake: 0, blunder: 1 });
    expect(r.flagged.map((m) => m.san)).toEqual(['Nf3']);
  });

  it('analyses at full strength, with the given think time, and never twice for the same position', async () => {
    const g = game(['Nf3', 'Nf6', 'Ng1', 'Ng8', 'Nf3', 'Nf6'], 'w');
    const engine = tableEngine({});
    await reviewGame(engine, g, 'w', { movetimeMs: 77 });
    expect(engine.calls.every((c) => c.options.elo === undefined && c.options.movetimeMs === 77)).toBe(true);
    const fens = engine.calls.map((c) => c.fen);
    expect(new Set(fens).size).toBe(fens.length);
  });

  it('reports progress and can be cancelled', async () => {
    const g = game(['e4', 'e5', 'Nf3', 'Nc6'], 'w');
    const seen: [number, number][] = [];
    await reviewGame(tableEngine({}), g, 'w', { movetimeMs: 10, onProgress: (d, t) => seen.push([d, t]) });
    expect(seen).toEqual([[0, 2], [1, 2], [2, 2]]);

    const c = new AbortController();
    c.abort();
    await expect(reviewGame(tableEngine({}), g, 'w', { movetimeMs: 10, signal: c.signal })).rejects.toThrow(EngineAbortError);
  });

  it('copes with an empty game', async () => {
    const r = await reviewGame(tableEngine({}), [], 'w', { movetimeMs: 10 });
    expect(r).toEqual({ moves: [], flagged: [], counts: { best: 0, good: 0, inaccuracy: 0, mistake: 0, blunder: 0 } });
  });
});
