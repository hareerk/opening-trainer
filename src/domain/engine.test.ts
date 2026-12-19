import { describe, expect, it } from 'vitest';
import { EngineAbortError, formatScore, isAbortError, MATE_CP, scoreToCp, scoreToWhite, whiteScoreOf, whiteShare } from './engine';
import { FakeChessEngine, firstLegalUci, materialScore } from './fakeEngine';
import { START_FEN } from './fen';

const AFTER_E4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1';

describe('score helpers', () => {
  it('flips a side-to-move score to White\'s point of view', () => {
    expect(scoreToWhite({ kind: 'cp', value: 50 }, 'b')).toEqual({ kind: 'cp', value: -50 });
    expect(scoreToWhite({ kind: 'mate', value: 3 }, 'b')).toEqual({ kind: 'mate', value: -3 });
    expect(scoreToWhite({ kind: 'cp', value: 50 }, 'w')).toEqual({ kind: 'cp', value: 50 });
  });

  it('reads the side to move from a full FEN', () => {
    expect(whiteScoreOf({ bestMove: 'e7e5', score: { kind: 'cp', value: 30 } }, AFTER_E4)).toEqual({ kind: 'cp', value: -30 });
    expect(whiteScoreOf({ bestMove: null, score: null }, START_FEN)).toBeNull();
  });

  it('turns mate into a huge centipawn value that is closer to MATE_CP when the mate is nearer', () => {
    expect(scoreToCp({ kind: 'mate', value: 1 })).toBeGreaterThan(scoreToCp({ kind: 'mate', value: 8 }));
    expect(scoreToCp({ kind: 'mate', value: -2 })).toBeLessThan(-5000);
    expect(scoreToCp({ kind: 'mate', value: 1 })).toBeLessThanOrEqual(MATE_CP);
    expect(scoreToCp({ kind: 'cp', value: -120 })).toBe(-120);
  });

  it('gives a bar share of 50% when level, rising and bounded, and pinned for mate', () => {
    expect(whiteShare({ kind: 'cp', value: 0 })).toBe(0.5);
    expect(whiteShare(null)).toBe(0.5);
    expect(whiteShare({ kind: 'cp', value: 200 })).toBeGreaterThan(0.5);
    expect(whiteShare({ kind: 'cp', value: -200 })).toBeLessThan(0.5);
    expect(whiteShare({ kind: 'cp', value: 5000 })).toBeLessThan(1);
    expect(whiteShare({ kind: 'mate', value: 4 })).toBe(1);
    expect(whiteShare({ kind: 'mate', value: -4 })).toBe(0);
  });

  it('formats scores for the bar label', () => {
    expect(formatScore({ kind: 'cp', value: 35 })).toBe('+0.35');
    expect(formatScore({ kind: 'cp', value: -120 })).toBe('-1.20');
    expect(formatScore({ kind: 'cp', value: 0 })).toBe('0.00');
    expect(formatScore({ kind: 'mate', value: 3 })).toBe('M3');
    expect(formatScore({ kind: 'mate', value: -3 })).toBe('-M3');
    expect(formatScore(null)).toBe('0.00');
  });

  it('recognises abort errors', () => {
    expect(isAbortError(new EngineAbortError())).toBe(true);
    expect(isAbortError(new Error('x'))).toBe(false);
    expect(isAbortError('x')).toBe(false);
  });
});

describe('FakeChessEngine', () => {
  it('is deterministic and legal', async () => {
    const a = new FakeChessEngine();
    const first = await a.getBestMove(START_FEN, { movetimeMs: 10 });
    const second = await new FakeChessEngine().getBestMove(START_FEN, { movetimeMs: 10 });
    expect(first).toEqual(second);
    expect(first.bestMove).toBe(firstLegalUci(START_FEN));
    expect(a.calls).toHaveLength(1);
  });

  it('reports no move when the game is over', async () => {
    const mated = 'rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3';
    expect((await new FakeChessEngine().getBestMove(mated, { movetimeMs: 1 })).bestMove).toBeNull();
  });

  it('scores by material from the side to move', () => {
    expect(materialScore(START_FEN)).toEqual({ kind: 'cp', value: 0 });
    expect(materialScore('rnbqkbnr/ppp1pppp/8/3P4/8/8/PPPP1PPP/RNBQKBNR b KQkq - 0 2')).toEqual({ kind: 'cp', value: -100 });
  });

  it('rejects at once when the signal is already aborted', async () => {
    const c = new AbortController();
    c.abort();
    const e = new FakeChessEngine();
    await expect(e.getBestMove(START_FEN, { movetimeMs: 1, signal: c.signal })).rejects.toThrow(EngineAbortError);
    expect(e.aborted).toBe(1);
  });

  it('in manual mode stays pending until resolved, and can be aborted', async () => {
    const e = new FakeChessEngine({ manual: true });
    const c = new AbortController();
    const done = e.getBestMove(START_FEN, { movetimeMs: 1, signal: c.signal });
    const settled = vi_fn();
    done.then(settled, settled);
    await Promise.resolve();
    expect(e.pendingCount).toBe(1);
    expect(settled.count).toBe(0);
    c.abort();
    await expect(done).rejects.toThrow(EngineAbortError);
    expect(e.pendingCount).toBe(0);

    const again = e.getBestMove(START_FEN, { movetimeMs: 1 });
    e.resolveNext();
    expect((await again).bestMove).not.toBeNull();
  });

  it('rejects pending searches on dispose and counts calls', async () => {
    const e = new FakeChessEngine({ manual: true });
    const p = e.getBestMove(START_FEN, { movetimeMs: 1 });
    await e.dispose();
    await expect(p).rejects.toThrow(EngineAbortError);
    expect(e.disposeCount).toBe(1);
  });

  it('can fail to init', async () => {
    await expect(new FakeChessEngine({ failInit: new Error('no wasm') }).init()).rejects.toThrow('no wasm');
  });
});

function vi_fn() {
  const f = Object.assign(() => { f.count++; }, { count: 0 });
  return f;
}
