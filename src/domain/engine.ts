import { sideToMove } from './fen';
import type { Side } from './types';

/** An engine score, as UCI reports it: from the point of view of the side to move. */
export type EngineScore = { kind: 'cp'; value: number } | { kind: 'mate'; value: number };

export interface EngineOptions {
  /** Limit playing strength. Omit for full strength (used when reviewing games). */
  elo?: number;
  movetimeMs: number;
  /** Aborting stops the search; the promise then rejects with `EngineAbortError`. */
  signal?: AbortSignal;
}

export interface EngineMove {
  /** UCI move such as e2e4 or e7e8q; null when the position has no legal move. */
  bestMove: string | null;
  /** Score for the side to move in the searched position; null if the engine gave none. */
  score: EngineScore | null;
}

/**
 * The only thing the app knows about a chess engine. The real one speaks UCI to a WASM Stockfish in a Web Worker;
 * tests inject `FakeChessEngine`.
 */
export interface ChessEngine {
  /** Boot the engine. Safe to call more than once. */
  init(): Promise<void>;
  getBestMove(fen: string, options: EngineOptions): Promise<EngineMove>;
  /** Stop any search and free the engine. Safe to call more than once. */
  dispose(): Promise<void>;
}

export class EngineAbortError extends Error {
  constructor(message = 'The search was cancelled.') {
    super(message);
    this.name = 'AbortError';
  }
}

export function isAbortError(e: unknown): boolean {
  return e instanceof Error && e.name === 'AbortError';
}

/** Centipawn value used for forced mate when scores have to be compared or summed. */
export const MATE_CP = 10_000;

/** A score as centipawns. Mate counts as a huge score, slightly smaller the further away the mate is. */
export function scoreToCp(score: EngineScore): number {
  if (score.kind === 'cp') return score.value;
  const sign = score.value >= 0 ? 1 : -1;
  return sign * Math.max(MATE_CP - Math.abs(score.value) * 10, 5_000);
}

/** Convert a side-to-move score to White's point of view. */
export function scoreToWhite(score: EngineScore, toMove: Side): EngineScore {
  return toMove === 'w' ? score : { kind: score.kind, value: -score.value };
}

/** Score of the position in `fen`, from White's point of view. */
export function whiteScoreOf(move: EngineMove, fen: string): EngineScore | null {
  if (!move.score) return null;
  return scoreToWhite(move.score, sideToMove(fen.split(' ').slice(0, 4).join(' ')));
}

/** Share of the eval bar that belongs to White, 0..1. Smooth in centipawns, pinned at the ends for mate. */
export function whiteShare(score: EngineScore | null): number {
  if (!score) return 0.5;
  if (score.kind === 'mate') return score.value > 0 ? 1 : score.value < 0 ? 0 : 0.5;
  return 1 / (1 + Math.exp(-score.value / 400));
}

/** "+0.35", "-1.20", "M3" (White mates in 3), "-M3" (Black mates in 3). */
export function formatScore(score: EngineScore | null): string {
  if (!score) return '0.00';
  if (score.kind === 'mate') return score.value >= 0 ? `M${score.value}` : `-M${Math.abs(score.value)}`;
  const pawns = score.value / 100;
  return `${pawns > 0 ? '+' : ''}${pawns.toFixed(2)}`;
}
