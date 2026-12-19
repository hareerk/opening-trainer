import type { ChessEngine, EngineMove, EngineOptions } from '../domain/engine';

type Loader = () => Promise<{ createStockfishEngine: () => ChessEngine }>;

/**
 * A `ChessEngine` that fetches the Stockfish module (and so the Worker and WASM) only when it is first needed.
 * Importing this file is free; the heavy code arrives with `init()`.
 */
export function createLazyEngine(load: Loader = () => import('./stockfishEngine')): ChessEngine {
  let inner: Promise<ChessEngine> | null = null;
  let disposed = false;

  const get = (): Promise<ChessEngine> => {
    if (disposed) return Promise.reject(new Error('The engine has been disposed.'));
    inner ??= load()
      .then((m) => m.createStockfishEngine())
      .catch((e: unknown) => {
        inner = null; // a failed download can be retried
        throw e;
      });
    return inner;
  };

  return {
    async init() {
      const engine = await get();
      await engine.init();
    },
    async getBestMove(fen: string, options: EngineOptions): Promise<EngineMove> {
      return (await get()).getBestMove(fen, options);
    },
    async dispose() {
      if (disposed) return;
      disposed = true;
      const started = inner;
      inner = null;
      if (started) await (await started).dispose();
    },
  };
}
