import { Chess } from 'chess.js';
import { EngineAbortError } from './engine';
import type { ChessEngine, EngineMove, EngineOptions, EngineScore } from './engine';

const VALUE: Record<string, number> = { p: 100, n: 300, b: 300, r: 500, q: 900, k: 0 };

/** Material balance in centipawns for the side to move. */
export function materialScore(fen: string): EngineScore {
  const chess = new Chess(fen);
  let white = 0;
  for (const row of chess.board()) {
    for (const sq of row) if (sq) white += sq.color === 'w' ? VALUE[sq.type] : -VALUE[sq.type];
  }
  return { kind: 'cp', value: chess.turn() === 'w' ? white : -white };
}

/** The legal move with the smallest UCI string: arbitrary, but identical on every run. */
export function firstLegalUci(fen: string): string | null {
  const moves = new Chess(fen).moves({ verbose: true }).map((m) => m.lan);
  return moves.length === 0 ? null : moves.sort()[0];
}

export interface FakeEngineConfig {
  /** Choose the engine's move. Defaults to `firstLegalUci`. */
  pick?: (fen: string, options: EngineOptions) => string | null;
  /** Report a score. Defaults to material balance. */
  score?: (fen: string) => EngineScore | null;
  /** Searches stay pending until `resolveNext()` or an abort; for testing cancellation and races. */
  manual?: boolean;
  /** Make `init()` reject. */
  failInit?: Error;
}

interface Pending {
  resolve: () => void;
  reject: (e: Error) => void;
}

/** A fast, deterministic engine for tests. It plays legal moves and never spawns a worker. */
export class FakeChessEngine implements ChessEngine {
  readonly calls: { fen: string; options: EngineOptions }[] = [];
  initCount = 0;
  disposeCount = 0;
  aborted = 0;
  private readonly pending: Pending[] = [];

  constructor(private readonly config: FakeEngineConfig = {}) {}

  get pendingCount(): number {
    return this.pending.length;
  }

  async init(): Promise<void> {
    this.initCount++;
    if (this.config.failInit) throw this.config.failInit;
  }

  async getBestMove(fen: string, options: EngineOptions): Promise<EngineMove> {
    this.calls.push({ fen, options });
    const { signal } = options;
    if (signal?.aborted) {
      this.aborted++;
      throw new EngineAbortError();
    }
    if (this.config.manual) {
      await new Promise<void>((resolve, reject) => {
        const entry: Pending = { resolve, reject };
        this.pending.push(entry);
        signal?.addEventListener(
          'abort',
          () => {
            const i = this.pending.indexOf(entry);
            if (i >= 0) this.pending.splice(i, 1);
            this.aborted++;
            reject(new EngineAbortError());
          },
          { once: true },
        );
      });
    } else {
      await Promise.resolve();
      if (signal?.aborted) {
        this.aborted++;
        throw new EngineAbortError();
      }
    }
    const pick = this.config.pick ?? ((f: string) => firstLegalUci(f));
    const score = this.config.score ?? materialScore;
    return { bestMove: pick(fen, options), score: score(fen) };
  }

  /** Let the oldest pending search finish (manual mode). */
  resolveNext(): void {
    this.pending.shift()?.resolve();
  }

  async dispose(): Promise<void> {
    this.disposeCount++;
    for (const p of this.pending.splice(0)) p.reject(new EngineAbortError('The engine was disposed.'));
  }
}
