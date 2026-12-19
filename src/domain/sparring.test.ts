import { describe, expect, it } from 'vitest';
import { FakeChessEngine } from './fakeEngine';
import { START_FEN } from './fen';
import { evalForDisplay, SparringSession } from './sparring';
import type { SparringConfig, SparringState } from './sparring';

const cfg = (over: Partial<SparringConfig> = {}): SparringConfig => ({
  startFen: START_FEN,
  userSide: 'w',
  elo: 1500,
  movetimeMs: 100,
  ...over,
});

/** An engine that answers with these moves in order. */
function scripted(moves: string[], extra: ConstructorParameters<typeof FakeChessEngine>[0] = {}) {
  const queue = [...moves];
  return new FakeChessEngine({ ...extra, pick: () => queue.shift() ?? null });
}

const settle = async (n = 20) => {
  for (let i = 0; i < n; i++) await Promise.resolve();
};

describe('starting a game', () => {
  it('waits for you when you are White, without asking the engine', async () => {
    const engine = new FakeChessEngine();
    const s = new SparringSession(engine);
    await s.start(cfg());
    expect(s.getState().phase).toBe('your-turn');
    expect(engine.initCount).toBe(1);
    expect(engine.calls).toHaveLength(0);
    expect(s.getState().moves).toEqual([]);
  });

  it('lets the engine open when you are Black', async () => {
    const engine = scripted(['e2e4']);
    const s = new SparringSession(engine);
    await s.start(cfg({ userSide: 'b' }));
    const st = s.getState();
    expect(st.phase).toBe('your-turn');
    expect(st.moves.map((m) => [m.by, m.san])).toEqual([['engine', 'e4']]);
    expect(st.lastMove).toEqual({ from: 'e2', to: 'e4' });
    expect(engine.calls[0].options).toMatchObject({ elo: 1500, movetimeMs: 100 });
    expect(engine.calls[0].fen).toBe(START_FEN);
  });

  it('accepts a 4-field position key as the start', async () => {
    const s = new SparringSession(new FakeChessEngine());
    await s.start(cfg({ startFen: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq -', userSide: 'b' }));
    expect(s.getState().phase).toBe('your-turn');
    expect(s.getState().fen).toContain('4P3');
  });

  it('starts from the middle of a line and lets the engine move first if it is its turn', async () => {
    const engine = scripted(['e7e5']);
    const s = new SparringSession(engine);
    await s.start(cfg({ startFen: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1', userSide: 'w', lead: '1. e4' }));
    expect(s.getState().moves[0].san).toBe('e5');
    expect(s.getState().config?.lead).toBe('1. e4');
    expect(s.getState().phase).toBe('your-turn');
  });

  it('reports an invalid start position as an error', async () => {
    const s = new SparringSession(new FakeChessEngine());
    await s.start(cfg({ startFen: 'not a fen' }));
    expect(s.getState().phase).toBe('error');
  });

  it('reports an engine that cannot start', async () => {
    const s = new SparringSession(new FakeChessEngine({ failInit: new Error('no wasm') }));
    await s.start(cfg());
    expect(s.getState()).toMatchObject({ phase: 'error', error: 'no wasm' });
  });

  it('is over at once if the start position is already decided', async () => {
    const stalemate = new SparringSession(new FakeChessEngine());
    await stalemate.start(cfg({ startFen: '7k/5Q2/6K1/8/8/8/8/8 b - - 0 1', userSide: 'b' }));
    expect(stalemate.getState()).toMatchObject({ phase: 'over', result: { kind: 'draw', reason: 'stalemate' } });
    const bare = new SparringSession(new FakeChessEngine());
    await bare.start(cfg({ startFen: '8/8/8/4k3/8/8/4K3/8 w - - 0 1' }));
    expect(bare.getState().result).toEqual({ kind: 'draw', reason: 'insufficient-material' });
  });
});

describe('playing moves', () => {
  it('plays your move, then the engine replies, then waits for you again', async () => {
    const engine = scripted(['e7e5']);
    const s = new SparringSession(engine);
    await s.start(cfg());
    expect(s.userMove('e2', 'e4')).toBe(true);
    expect(s.getState().phase).toBe('engine-turn');
    await settle();
    const st = s.getState();
    expect(st.phase).toBe('your-turn');
    expect(st.moves.map((m) => `${m.by}:${m.san}`)).toEqual(['you:e4', 'engine:e5']);
    expect(st.moves[0]).toMatchObject({ ply: 1, uci: 'e2e4', fenBefore: START_FEN });
    expect(st.moves[1].fenBefore).toBe(st.moves[0].fenAfter);
    expect(engine.calls[0].fen).toBe(st.moves[0].fenAfter);
  });

  it('refuses illegal moves and moves out of turn, leaving the state untouched', async () => {
    const s = new SparringSession(scripted(['e7e5']));
    expect(s.userMove('e2', 'e4')).toBe(false); // not started
    await s.start(cfg());
    const before = s.getState();
    expect(s.userMove('e2', 'e5')).toBe(false);
    expect(s.userMove('e7', 'e5')).toBe(false); // opponent's pawn
    expect(s.getState()).toBe(before);
    expect(s.userMove('e2', 'e4')).toBe(true);
    expect(s.userMove('d2', 'd4')).toBe(false); // engine is thinking
  });

  it('handles castling by dropping the king on its rook, and en passant', async () => {
    const s = new SparringSession(scripted(['a7a6', 'a6a5']));
    await s.start(cfg({ startFen: 'r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1' }));
    expect(s.userMove('e1', 'h1')).toBe(true);
    await settle();
    expect(s.getState().moves[0].san).toBe('O-O');

    const ep = new SparringSession(scripted(['d7d5']));
    await ep.start(cfg({ startFen: 'rnbqkbnr/ppp1pppp/8/3pP3/8/8/PPPP1PPP/RNBQKBNR w KQkq d6 0 3' }));
    expect(ep.userMove('e5', 'd6')).toBe(true);
    expect(ep.getState().moves[0].san).toBe('exd6');
    expect(ep.getState().fen).not.toContain('3pP3');
  });

  it('promotes when a promotion piece is given', async () => {
    const s = new SparringSession(scripted(['h8g8']));
    await s.start(cfg({ startFen: '7k/P7/8/8/8/8/8/K7 w - - 0 1' }));
    expect(s.userMove('a7', 'a8', 'n')).toBe(true);
    expect(s.getState().moves[0].uci).toBe('a7a8n');
  });
});

describe('game ending', () => {
  it('ends in checkmate when you mate', async () => {
    const engine = new FakeChessEngine();
    const s = new SparringSession(engine);
    await s.start(cfg({ startFen: 'rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq g3 0 2', userSide: 'b' }));
    expect(s.userMove('d8', 'h4')).toBe(true);
    await settle();
    expect(s.getState()).toMatchObject({ phase: 'over', result: { kind: 'checkmate', winner: 'b' } });
    expect(engine.calls).toHaveLength(0);
    expect(s.userMove('a7', 'a6')).toBe(false);
  });

  it('ends in checkmate when the engine mates you', async () => {
    const s = new SparringSession(scripted(['d8h4']));
    await s.start(cfg({ startFen: 'rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR w KQkq - 0 2' }));
    s.userMove('g2', 'g4');
    await settle();
    expect(s.getState().result).toEqual({ kind: 'checkmate', winner: 'b' });
    expect(s.getState().phase).toBe('over');
  });

  it('draws by threefold repetition', async () => {
    const s = new SparringSession(scripted(['g8f6', 'f6g8', 'g8f6', 'f6g8']));
    await s.start(cfg());
    for (const [from, to] of [['g1', 'f3'], ['f3', 'g1'], ['g1', 'f3'], ['f3', 'g1']]) {
      expect(s.userMove(from, to)).toBe(true);
      await settle();
    }
    expect(s.getState()).toMatchObject({ phase: 'over', result: { kind: 'draw', reason: 'repetition' } });
  });

  it('draws by the fifty-move rule', async () => {
    const s = new SparringSession(scripted(['h8g8']));
    await s.start(cfg({ startFen: '7k/8/8/8/8/8/8/KR6 w - - 99 80' }));
    s.userMove('b1', 'c1');
    await settle();
    expect(s.getState().result).toEqual({ kind: 'draw', reason: 'fifty-move' });
  });

  it('shows the verdict on the eval bar once the game is decided', async () => {
    const s = new SparringSession(new FakeChessEngine());
    await s.start(cfg({ startFen: 'rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq g3 0 2', userSide: 'b' }));
    s.userMove('d8', 'h4');
    expect(evalForDisplay(s.getState())).toEqual({ kind: 'mate', value: -1 });
    const draw = new SparringSession(new FakeChessEngine());
    await draw.start(cfg({ startFen: '8/8/8/4k3/8/8/4K3/8 w - - 0 1' }));
    expect(evalForDisplay(draw.getState())).toEqual({ kind: 'cp', value: 0 });
    expect(evalForDisplay({ ...draw.getState(), result: null, evalWhite: { kind: 'cp', value: 12 } })).toEqual({ kind: 'cp', value: 12 });
  });
});

describe('resigning', () => {
  it('gives the win to the engine and cancels a search in flight', async () => {
    const engine = new FakeChessEngine({ manual: true });
    const s = new SparringSession(engine);
    await s.start(cfg());
    s.userMove('e2', 'e4');
    await settle();
    expect(engine.pendingCount).toBe(1);
    s.resign();
    await settle();
    expect(s.getState()).toMatchObject({ phase: 'over', result: { kind: 'resigned', winner: 'b' } });
    expect(engine.aborted).toBe(1);
    expect(s.getState().moves).toHaveLength(1);
  });

  it('does nothing before a game or after it ended', async () => {
    const s = new SparringSession(new FakeChessEngine());
    s.resign();
    expect(s.getState().phase).toBe('idle');
    await s.start(cfg({ startFen: '8/8/8/4k3/8/8/4K3/8 w - - 0 1' }));
    s.resign();
    expect(s.getState().result?.kind).toBe('draw');
  });
});

describe('changing Elo and restarting mid-search', () => {
  it('cancels the running search and re-asks at the new Elo, applying exactly one reply', async () => {
    const engine = new FakeChessEngine({ manual: true, pick: () => 'e7e5' });
    const s = new SparringSession(engine);
    await s.start(cfg());
    s.userMove('e2', 'e4');
    await settle();
    expect(engine.calls.map((c) => c.options.elo)).toEqual([1500]);

    s.setElo(2200);
    await settle();
    expect(engine.aborted).toBe(1);
    expect(engine.calls.map((c) => c.options.elo)).toEqual([1500, 2200]);
    expect(s.getState().config?.elo).toBe(2200);
    expect(s.getState().phase).toBe('engine-turn');

    engine.resolveNext();
    await settle();
    expect(s.getState().moves.map((m) => m.san)).toEqual(['e4', 'e5']);
    expect(s.getState().phase).toBe('your-turn');
  });

  it('just remembers the new Elo when it is your turn, and uses it for the next engine move', async () => {
    const engine = scripted(['e7e5']);
    const s = new SparringSession(engine);
    await s.start(cfg());
    s.setElo(1800);
    expect(s.getState().phase).toBe('your-turn');
    s.userMove('e2', 'e4');
    await settle();
    expect(engine.calls[0].options.elo).toBe(1800);
  });

  it('restarting cancels the search and a late reply can never touch the new game', async () => {
    const engine = new FakeChessEngine({ manual: true, pick: () => 'e7e5' });
    const s = new SparringSession(engine);
    await s.start(cfg());
    s.userMove('e2', 'e4');
    await settle();
    const restarted = s.restart();
    await settle();
    await restarted;
    expect(engine.aborted).toBe(1);
    expect(s.getState()).toMatchObject({ phase: 'your-turn', moves: [] });
    engine.resolveNext(); // nothing pending: the old search is gone
    await settle();
    expect(s.getState().moves).toEqual([]);
  });

  it('survives restarting before the first engine answer when the engine opens', async () => {
    const engine = new FakeChessEngine({ manual: true, pick: () => 'e2e4' });
    const s = new SparringSession(engine);
    const first = s.start(cfg({ userSide: 'b' }));
    await settle();
    const second = s.start(cfg({ userSide: 'b' }));
    await settle();
    engine.resolveNext();
    await Promise.all([first, second]);
    expect(s.getState().moves.map((m) => m.san)).toEqual(['e4']);
    expect(s.getState().phase).toBe('your-turn');
  });
});

describe('live evaluation', () => {
  const evalCfg = (over: Partial<SparringConfig> = {}) => cfg({ evalMovetimeMs: 250, ...over });

  it('analyses your position at full strength while you think, and shows it from White\'s side', async () => {
    const engine = new FakeChessEngine({ score: () => ({ kind: 'cp', value: 35 }) });
    const s = new SparringSession(engine);
    await s.start(evalCfg());
    await settle();
    expect(engine.calls).toHaveLength(1);
    expect(engine.calls[0].options.elo).toBeUndefined();
    expect(engine.calls[0].options.movetimeMs).toBe(250);
    expect(s.getState().evalWhite).toEqual({ kind: 'cp', value: 35 });
    expect(s.getState().phase).toBe('your-turn');
  });

  it('flips the score when Black is to move', async () => {
    const engine = new FakeChessEngine({ score: () => ({ kind: 'cp', value: 35 }), pick: () => 'e2e4' });
    const s = new SparringSession(engine);
    await s.start(evalCfg({ userSide: 'b' }));
    await settle();
    expect(s.getState().evalWhite).toEqual({ kind: 'cp', value: -35 });
  });

  it('does not use the strength-limited reply\'s own score', async () => {
    const engine = new FakeChessEngine({ score: (fen) => (fen.includes(' b ') ? { kind: 'cp', value: 999 } : { kind: 'cp', value: 10 }), pick: () => 'e7e5' });
    const s = new SparringSession(engine);
    await s.start(evalCfg());
    await settle();
    s.userMove('e2', 'e4');
    await settle();
    // After the engine's e5 it is White's turn again: the shown eval is the new analysis (+10), never the 999.
    expect(s.getState().evalWhite).toEqual({ kind: 'cp', value: 10 });
  });

  it('cancels the analysis the moment you move', async () => {
    const engine = new FakeChessEngine({ manual: true });
    const s = new SparringSession(engine);
    await s.start(evalCfg());
    await settle();
    expect(engine.pendingCount).toBe(1); // the analysis
    s.userMove('e2', 'e4');
    await settle();
    expect(engine.aborted).toBe(1);
    expect(engine.pendingCount).toBe(1); // now the engine's reply
    engine.resolveNext();
    await settle();
    expect(s.getState().moves).toHaveLength(2);
  });

  it('ignores an analysis that fails, and one that finishes after a reset', async () => {
    const failing = new FakeChessEngine({ score: () => { throw new Error('boom'); } });
    const a = new SparringSession(failing);
    await a.start(evalCfg());
    await settle();
    expect(a.getState().phase).toBe('your-turn');
    expect(a.getState().evalWhite).toBeNull();

    const slow = new FakeChessEngine({ manual: true });
    const b = new SparringSession(slow);
    await b.start(evalCfg());
    await settle();
    b.reset();
    slow.resolveNext();
    await settle();
    expect(b.getState().evalWhite).toBeNull();
    expect(b.getState().phase).toBe('idle');
  });

  it('does nothing when no eval think time is configured', async () => {
    const engine = new FakeChessEngine();
    const s = new SparringSession(engine);
    await s.start(cfg());
    await settle();
    expect(engine.calls).toHaveLength(0);
  });
});

describe('reset', () => {
  it('abandons the game, cancels a search in flight and returns to idle', async () => {
    const engine = new FakeChessEngine({ manual: true });
    const s = new SparringSession(engine);
    await s.start(cfg());
    s.userMove('e2', 'e4');
    await settle();
    s.reset();
    await settle();
    expect(s.getState()).toMatchObject({ phase: 'idle', moves: [], config: null });
    expect(engine.aborted).toBe(1);
    expect(s.userMove('d2', 'd4')).toBe(false);
    await s.start(cfg());
    expect(s.getState().phase).toBe('your-turn');
  });
});

describe('engine trouble', () => {
  it('turns an engine failure into an error state, and retry asks again', async () => {
    let fail = true;
    const engine = new FakeChessEngine({
      pick: () => {
        if (fail) throw new Error('engine crashed');
        return 'e7e5';
      },
    });
    const s = new SparringSession(engine);
    await s.start(cfg());
    s.userMove('e2', 'e4');
    await settle();
    expect(s.getState()).toMatchObject({ phase: 'error', error: 'engine crashed' });
    expect(s.getState().moves).toHaveLength(1);
    fail = false;
    await s.retry();
    expect(s.getState().phase).toBe('your-turn');
    expect(s.getState().moves.map((m) => m.san)).toEqual(['e4', 'e5']);
  });

  it('reports an illegal engine move and a missing move', async () => {
    const illegal = new SparringSession(scripted(['e2e5']));
    await illegal.start(cfg());
    illegal.userMove('d2', 'd4');
    await settle();
    expect(illegal.getState().phase).toBe('error');
    expect(illegal.getState().error).toContain('illegal');

    const none = new SparringSession(scripted([]));
    await none.start(cfg());
    none.userMove('d2', 'd4');
    await settle();
    expect(none.getState().phase).toBe('error');
  });
});

describe('subscriptions and disposal', () => {
  it('notifies listeners of each change until they unsubscribe', async () => {
    const s = new SparringSession(new FakeChessEngine());
    const seen: string[] = [];
    const off = s.subscribe((st: SparringState) => seen.push(st.phase));
    await s.start(cfg());
    expect(seen).toEqual(['starting', 'your-turn']);
    off();
    s.userMove('e2', 'e4');
    expect(seen).toHaveLength(2);
  });

  it('dispose aborts the search, disposes the engine and silences everything', async () => {
    const engine = new FakeChessEngine({ manual: true });
    const s = new SparringSession(engine);
    await s.start(cfg());
    s.userMove('e2', 'e4');
    await settle();
    const seen: string[] = [];
    s.subscribe((st) => seen.push(st.phase));
    await s.dispose();
    await s.dispose();
    await settle();
    expect(engine.disposeCount).toBe(1);
    expect(engine.aborted).toBeGreaterThanOrEqual(1);
    expect(seen).toEqual([]);
    expect(s.userMove('d2', 'd4')).toBe(false);
    await s.start(cfg());
    expect(engine.initCount).toBe(1);
  });
});
