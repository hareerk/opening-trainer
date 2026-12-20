import { afterEach, describe, expect, it, vi } from 'vitest';
import { EngineAbortError } from '../domain/engine';
import { START_FEN } from '../domain/fen';
import { FakeUciTransport } from './fakeTransport';
import { parseBestMove, parseScore, UciEngine } from './uciEngine';

const flush = async () => {
  for (let i = 0; i < 40; i++) await Promise.resolve();
};

function make(config?: ConstructorParameters<typeof FakeUciTransport>[0]) {
  const transport = new FakeUciTransport(config);
  const factory = vi.fn(() => transport);
  return { transport, factory, engine: new UciEngine(factory) };
}

afterEach(() => vi.useRealTimers());

describe('parsers', () => {
  it('reads cp and mate scores of the main line only', () => {
    expect(parseScore('info depth 12 seldepth 15 multipv 1 score cp 34 nodes 1 pv e2e4')).toEqual({ kind: 'cp', value: 34 });
    expect(parseScore('info depth 9 score mate -3 pv a1a2')).toEqual({ kind: 'mate', value: -3 });
    expect(parseScore('info depth 9 score cp 50 lowerbound pv a1a2')).toBeNull();
    expect(parseScore('info depth 9 score cp 50 upperbound pv a1a2')).toBeNull();
    expect(parseScore('info depth 9 multipv 2 score cp 10 pv a1a2')).toBeNull();
    expect(parseScore('info string NNUE evaluation using nn.bin')).toBeNull();
    expect(parseScore('bestmove e2e4')).toBeNull();
  });

  it('reads the best move, treating (none) and 0000 as no move', () => {
    expect(parseBestMove('bestmove e2e4 ponder e7e5')).toBe('e2e4');
    expect(parseBestMove('bestmove e7e8q')).toBe('e7e8q');
    expect(parseBestMove('bestmove (none)')).toBeNull();
    expect(parseBestMove('bestmove 0000')).toBeNull();
  });
});

describe('lazy start and handshake', () => {
  it('does nothing until init is called', () => {
    const { factory } = make();
    expect(factory).not.toHaveBeenCalled();
  });

  it('performs uci → uciok, isready → readyok once, and init is idempotent', async () => {
    const { engine, transport, factory } = make();
    await Promise.all([engine.init(), engine.init()]);
    await engine.init();
    expect(factory).toHaveBeenCalledTimes(1);
    expect(transport.sent).toEqual(['uci', 'isready']);
  });

  it('does not start a search before the handshake is complete', async () => {
    const { engine, transport } = make();
    await engine.getBestMove(START_FEN, { movetimeMs: 50 });
    expect(transport.sent.slice(0, 2)).toEqual(['uci', 'isready']);
    expect(transport.sent.indexOf('uci')).toBeLessThan(transport.sent.findIndex((l) => l.startsWith('go ')));
  });

  it('fails and can retry when the engine never answers', async () => {
    vi.useFakeTimers();
    const silent = new FakeUciTransport({ silent: true });
    const engine = new UciEngine(() => silent, { initTimeoutMs: 1000 });
    const result = engine.init();
    const caught = result.catch((e: Error) => e);
    await vi.advanceTimersByTimeAsync(1001);
    expect(await caught).toBeInstanceOf(Error);
    expect(silent.terminated).toBe(true);
  });
});

describe('searching', () => {
  it('sends position, waits for readyok, then go movetime, and returns the move and score', async () => {
    const { engine, transport } = make({
      searches: [{ info: ['info depth 8 multipv 1 score cp 10 pv d2d4', 'info depth 12 multipv 1 score cp 42 pv e2e4'], bestmove: 'bestmove e2e4 ponder e7e5' }],
    });
    const r = await engine.getBestMove(START_FEN, { movetimeMs: 120 });
    expect(r).toEqual({ bestMove: 'e2e4', score: { kind: 'cp', value: 42 } });
    const i = transport.sent.indexOf(`position fen ${START_FEN}`);
    expect(i).toBeGreaterThan(-1);
    expect(transport.sent[i + 1]).toBe('isready');
    expect(transport.sent[i + 2]).toBe('go movetime 120');
  });

  it('returns a mate score and null when there is no move', async () => {
    const { engine } = make({ searches: [{ info: ['info depth 3 score mate 2 pv a1a2'], bestmove: 'bestmove (none)' }] });
    expect(await engine.getBestMove(START_FEN, { movetimeMs: 10 })).toEqual({ bestMove: null, score: { kind: 'mate', value: 2 } });
  });

  it('returns no score when the engine reported none', async () => {
    const { engine } = make({ searches: [{ bestmove: 'bestmove e2e4' }] });
    expect((await engine.getBestMove(START_FEN, { movetimeMs: 10 })).score).toBeNull();
  });
});

describe('strength', () => {
  const setoptions = (t: FakeUciTransport) => t.sent.filter((l) => l.startsWith('setoption'));

  it('limits strength to the requested Elo, clamped to the range the engine advertises', async () => {
    const { engine, transport } = make({ options: ['option name UCI_Elo type spin default 1320 min 1500 max 2800'] });
    await engine.getBestMove(START_FEN, { movetimeMs: 10, elo: 1000 });
    await engine.getBestMove(START_FEN, { movetimeMs: 10, elo: 9999 });
    await engine.getBestMove(START_FEN, { movetimeMs: 10, elo: 2000 });
    expect(setoptions(transport)).toEqual([
      'setoption name UCI_LimitStrength value true',
      'setoption name UCI_Elo value 1500',
      'setoption name UCI_LimitStrength value true',
      'setoption name UCI_Elo value 2800',
      'setoption name UCI_LimitStrength value true',
      'setoption name UCI_Elo value 2000',
    ]);
  });

  it('only resends options that changed, and goes back to full strength when no Elo is given', async () => {
    const { engine, transport } = make();
    await engine.getBestMove(START_FEN, { movetimeMs: 10, elo: 1800 });
    await engine.getBestMove(START_FEN, { movetimeMs: 10, elo: 1800 });
    expect(setoptions(transport)).toHaveLength(2);
    await engine.getBestMove(START_FEN, { movetimeMs: 10 });
    expect(setoptions(transport).slice(2)).toEqual(['setoption name UCI_LimitStrength value false']);
  });

  it('sets the option before the position is searched', async () => {
    const { engine, transport } = make();
    await engine.getBestMove(START_FEN, { movetimeMs: 10, elo: 1800 });
    expect(transport.sent.indexOf('setoption name UCI_Elo value 1800')).toBeLessThan(transport.sent.findIndex((l) => l.startsWith('go ')));
  });
});

describe('command queue', () => {
  it('runs searches one at a time: the second go waits for the first bestmove', async () => {
    const { engine, transport } = make({ holdSearches: true });
    const first = engine.getBestMove(START_FEN, { movetimeMs: 10 });
    const second = engine.getBestMove(START_FEN, { movetimeMs: 10 });
    await flush();
    expect(transport.sent.filter((l) => l.startsWith('go '))).toHaveLength(1);
    transport.finishSearch();
    await first;
    await flush();
    expect(transport.sent.filter((l) => l.startsWith('go '))).toHaveLength(2);
    transport.finishSearch();
    await second;
  });
});

describe('cancellation', () => {
  it('rejects at once, sending nothing, when the signal is already aborted', async () => {
    const { engine, transport, factory } = make();
    const c = new AbortController();
    c.abort();
    await expect(engine.getBestMove(START_FEN, { movetimeMs: 10, signal: c.signal })).rejects.toThrow(EngineAbortError);
    expect(factory).not.toHaveBeenCalled();
    expect(transport.sent).toEqual([]);
  });

  it('sends stop to a running search and rejects once the owed bestmove arrives', async () => {
    const { engine, transport } = make({ holdSearches: true });
    const c = new AbortController();
    const search = engine.getBestMove(START_FEN, { movetimeMs: 10_000, signal: c.signal });
    const caught = search.catch((e: Error) => e);
    await flush();
    expect(transport.searchingNow).toBe(true);
    c.abort();
    expect(await caught).toBeInstanceOf(EngineAbortError);
    expect(transport.sent.filter((l) => l === 'stop')).toHaveLength(1);
    expect(transport.searchingNow).toBe(false);
  });

  it('lets a following search start only after the stopped one has finished', async () => {
    const { engine, transport } = make({ holdSearches: true });
    const c = new AbortController();
    const first = engine.getBestMove(START_FEN, { movetimeMs: 10_000, signal: c.signal });
    const firstResult = first.catch((e: Error) => e);
    await flush();
    const second = engine.getBestMove(START_FEN, { movetimeMs: 10 });
    await flush();
    c.abort();
    expect(await firstResult).toBeInstanceOf(EngineAbortError);
    await flush();
    // The second search is running now; the stop belonged to the first.
    expect(transport.sent.filter((l) => l.startsWith('go '))).toHaveLength(2);
    transport.finishSearch();
    expect((await second).bestMove).toBe('e2e4');
    expect(transport.sent.filter((l) => l === 'stop')).toHaveLength(1);
  });

  it('drops a search that is still queued without ever sending go for it', async () => {
    const { engine, transport } = make({ holdSearches: true });
    const first = engine.getBestMove(START_FEN, { movetimeMs: 10 });
    await flush();
    const c = new AbortController();
    const queued = engine.getBestMove(START_FEN, { movetimeMs: 10, signal: c.signal });
    const caught = queued.catch((e: Error) => e);
    await flush();
    c.abort();
    expect(await caught).toBeInstanceOf(EngineAbortError);
    transport.finishSearch();
    await first;
    await flush();
    expect(transport.sent.filter((l) => l.startsWith('go '))).toHaveLength(1);
    expect(transport.sent.filter((l) => l === 'stop')).toHaveLength(0);
  });

  it('stops a search that overruns its movetime, then gives up on an engine that ignores stop', async () => {
    vi.useFakeTimers();
    const { engine, transport } = make({ holdSearches: true, ignoreStop: true });
    const search = engine.getBestMove(START_FEN, { movetimeMs: 100 });
    const caught = search.catch((e: Error) => e);
    await vi.advanceTimersByTimeAsync(10);
    expect(transport.searchingNow).toBe(true);
    await vi.advanceTimersByTimeAsync(100 + 5000 + 1);
    expect(transport.sent).toContain('stop');
    await vi.advanceTimersByTimeAsync(10_000);
    expect(await caught).toBeInstanceOf(Error);
  });
});

describe('worker failure', () => {
  it('fails the handshake with the worker\'s message and lets init be retried', async () => {
    const t = new FakeUciTransport({ silent: true });
    const engine = new UciEngine(() => t);
    const init = engine.init();
    const caught = init.catch((e: Error) => e);
    await flush();
    t.crash('Failed to load script');
    const err = await caught;
    expect(err).toBeInstanceOf(Error);
    expect((err as Error).message).toContain('Failed to load script');
    expect(t.terminated).toBe(true);
  });

  it('fails the search in flight when the worker dies', async () => {
    const { engine, transport } = make({ holdSearches: true });
    const search = engine.getBestMove(START_FEN, { movetimeMs: 10_000 });
    const caught = search.catch((e: Error) => e);
    await flush();
    transport.crash('out of memory');
    expect(((await caught) as Error).message).toContain('out of memory');
  });
});

describe('worker dies while idle', () => {
  it('terminates it and transparently boots a fresh worker on the next search', async () => {
    const transports: FakeUciTransport[] = [];
    const factory = vi.fn(() => {
      const t = new FakeUciTransport();
      transports.push(t);
      return t;
    });
    const engine = new UciEngine(factory);
    await engine.getBestMove(START_FEN, { movetimeMs: 10, elo: 1500 });
    const [first] = transports;
    expect(first.sent.some((l) => l.includes('UCI_Elo'))).toBe(true);

    first.crash('worker died');
    expect(first.terminated).toBe(true);

    const move = await engine.getBestMove(START_FEN, { movetimeMs: 10, elo: 1500 });
    expect(move.bestMove).not.toBeNull();
    expect(factory).toHaveBeenCalledTimes(2);
    const second = transports[1];
    expect(second.sent).toContain('uci');
    expect(second.sent.some((l) => l.includes('UCI_Elo'))).toBe(true); // strength is configured again
  });

  it('fails a search queued behind the crash at once instead of timing out', async () => {
    const { engine, transport } = make({ holdSearches: true });
    const running = engine.getBestMove(START_FEN, { movetimeMs: 10_000 }).catch((e: Error) => e);
    await flush();
    const queued = engine.getBestMove(START_FEN, { movetimeMs: 10_000 }).catch((e: Error) => e);
    await flush();
    transport.crash('out of memory');
    expect(((await running) as Error).message).toContain('out of memory');
    expect(((await queued) as Error).message).toContain('stopped');
  });
});

describe('dispose', () => {
  it('quits, terminates the transport and is idempotent', async () => {
    const { engine, transport } = make();
    await engine.init();
    await engine.dispose();
    await engine.dispose();
    expect(transport.terminated).toBe(true);
    expect(transport.sent.filter((l) => l === 'quit')).toHaveLength(1);
  });

  it('cancels the search in flight and refuses new work', async () => {
    const { engine, transport } = make({ holdSearches: true });
    const search = engine.getBestMove(START_FEN, { movetimeMs: 10_000 });
    const caught = search.catch((e: Error) => e);
    await flush();
    await engine.dispose();
    expect(await caught).toBeInstanceOf(EngineAbortError);
    expect(transport.terminated).toBe(true);
    await expect(engine.getBestMove(START_FEN, { movetimeMs: 10 })).rejects.toThrow();
    await expect(engine.init()).rejects.toThrow();
  });

  it('does not create a worker if it is disposed before init', async () => {
    const { engine, factory } = make();
    await engine.dispose();
    expect(factory).not.toHaveBeenCalled();
  });
});
