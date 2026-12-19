import { Chess } from 'chess.js';
import { EngineAbortError, scoreToCp, scoreToWhite } from './engine';
import type { ChessEngine, EngineScore } from './engine';
import type { SparringMove } from './sparring';
import type { Side } from './types';

export type MoveClass = 'best' | 'good' | 'inaccuracy' | 'mistake' | 'blunder';

/**
 * Drop in the chance of winning (0..1) that makes a move an inaccuracy, a mistake or a blunder.
 * Measured as winning chance rather than raw centipawns, so giving up a huge lead you still keep is not a blunder.
 */
export const LOSS_THRESHOLDS = { inaccuracy: 0.05, mistake: 0.1, blunder: 0.15 } as const;

/** Chance of winning for a score in centipawns, 0..1 (the curve Lichess fitted to real games). */
export function winChance(cp: number): number {
  return 1 / (1 + Math.exp(-0.00368208 * cp));
}

export function classifyDrop(drop: number): MoveClass {
  if (drop >= LOSS_THRESHOLDS.blunder) return 'blunder';
  if (drop >= LOSS_THRESHOLDS.mistake) return 'mistake';
  if (drop >= LOSS_THRESHOLDS.inaccuracy) return 'inaccuracy';
  return 'good';
}

export interface AnalysedMove {
  ply: number;
  san: string;
  uci: string;
  fenBefore: string;
  fenAfter: string;
  bestUci: string | null;
  bestSan: string | null;
  /** Evaluations from the user's point of view: what the best move kept, and what the move played left. */
  evalBest: EngineScore;
  evalPlayed: EngineScore;
  /** Centipawns lost against the best move, never negative. Mate scores are capped for display. */
  lossCp: number;
  /** Winning-chance drop, 0..1. */
  drop: number;
  cls: MoveClass;
}

export interface GameReview {
  moves: AnalysedMove[];
  /** The moves worth looking at: inaccuracies, mistakes and blunders, in game order. */
  flagged: AnalysedMove[];
  counts: Record<MoveClass, number>;
}

export interface ReviewOptions {
  movetimeMs: number;
  signal?: AbortSignal;
  onProgress?: (done: number, total: number) => void;
}

const DISPLAY_CAP_CP = 1500;

function sanFor(fen: string, uci: string | null): string | null {
  if (!uci) return null;
  try {
    return new Chess(fen).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).san;
  } catch {
    return null;
  }
}

function sideToMoveOf(fen: string): Side {
  return fen.split(' ')[1] === 'b' ? 'b' : 'w';
}

/** Verdict of a finished position for the player who just moved, or null if play goes on. */
function terminalScore(fen: string): EngineScore | null {
  const chess = new Chess(fen);
  if (chess.isCheckmate()) return { kind: 'mate', value: 0 };
  if (chess.isGameOver()) return { kind: 'cp', value: 0 };
  return null;
}

/**
 * Judge each of your moves with the engine at full strength: how good was the best move, and how good was yours.
 * Positions are analysed at most once, so repeated positions and the best move itself cost nothing extra.
 */
export async function reviewGame(
  engine: ChessEngine,
  moves: readonly SparringMove[],
  userSide: Side,
  options: ReviewOptions,
): Promise<GameReview> {
  const mine = moves.filter((m) => m.by === 'you');
  const cache = new Map<string, Promise<{ bestMove: string | null; score: EngineScore | null }>>();
  const analyse = (fen: string) => {
    let hit = cache.get(fen);
    if (!hit) {
      hit = engine.getBestMove(fen, { movetimeMs: options.movetimeMs, signal: options.signal });
      cache.set(fen, hit);
    }
    return hit;
  };
  /** Score of `fen` from the user's point of view. */
  const forUser = (score: EngineScore | null, fen: string): EngineScore => {
    if (!score) return { kind: 'cp', value: 0 };
    return userSide === sideToMoveOf(fen) ? score : scoreToWhite(score, 'b');
  };

  const analysed: AnalysedMove[] = [];
  options.onProgress?.(0, mine.length);
  for (const m of mine) {
    if (options.signal?.aborted) throw new EngineAbortError();
    const best = await analyse(m.fenBefore);
    const evalBest = forUser(best.score, m.fenBefore);
    let evalPlayed: EngineScore;
    if (best.bestMove === m.uci) {
      evalPlayed = evalBest;
    } else {
      const ended = terminalScore(m.fenAfter);
      if (ended) {
        evalPlayed = ended.kind === 'mate' ? { kind: 'mate', value: 1 } : ended;
      } else {
        const after = await analyse(m.fenAfter);
        evalPlayed = forUser(after.score, m.fenAfter);
      }
    }
    const cpBest = scoreToCp(evalBest);
    const cpPlayed = scoreToCp(evalPlayed);
    const drop = best.bestMove === m.uci ? 0 : Math.max(0, winChance(cpBest) - winChance(cpPlayed));
    const lossCp = best.bestMove === m.uci ? 0 : Math.min(DISPLAY_CAP_CP, Math.max(0, cpBest - cpPlayed));
    analysed.push({
      ply: m.ply,
      san: m.san,
      uci: m.uci,
      fenBefore: m.fenBefore,
      fenAfter: m.fenAfter,
      bestUci: best.bestMove,
      bestSan: sanFor(m.fenBefore, best.bestMove),
      evalBest,
      evalPlayed,
      lossCp,
      drop,
      cls: best.bestMove === m.uci ? 'best' : classifyDrop(drop),
    });
    options.onProgress?.(analysed.length, mine.length);
  }

  const counts: Record<MoveClass, number> = { best: 0, good: 0, inaccuracy: 0, mistake: 0, blunder: 0 };
  for (const a of analysed) counts[a.cls]++;
  return {
    moves: analysed,
    flagged: analysed.filter((a) => a.cls === 'inaccuracy' || a.cls === 'mistake' || a.cls === 'blunder'),
    counts,
  };
}
