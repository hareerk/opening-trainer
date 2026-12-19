import type { Move, PieceSymbol, Square } from 'chess.js';
import { chessFromKey, toPositionKey } from './fen';
import type { PositionKey } from './types';

export type PromotionPiece = Extract<PieceSymbol, 'q' | 'r' | 'b' | 'n'>;

export interface ResolvedMove {
  san: string;
  uci: string;
  from: Square;
  to: Square;
  nextFen: PositionKey;
}

export interface ResolveOptions {
  promotion?: PromotionPiece;
  /** Repertoire moves at this position; used to pick a promotion piece when none was given. */
  repertoireUcis?: readonly string[];
}

function toResolved(key: PositionKey, move: Move): ResolvedMove {
  const chess = chessFromKey(key);
  chess.move(move.san);
  return { san: move.san, uci: move.lan, from: move.from, to: move.to, nextFen: toPositionKey(chess.fen()) };
}

/** A king dropped on its own rook means castling on that side. */
function castlingByRookDrop(key: PositionKey, from: string, to: string, legal: Move[]): Move | undefined {
  const chess = chessFromKey(key);
  const king = chess.get(from as Square);
  const rook = chess.get(to as Square);
  if (!king || !rook || king.type !== 'k' || rook.type !== 'r' || king.color !== rook.color) return undefined;
  const flag = to.charCodeAt(0) > from.charCodeAt(0) ? 'k' : 'q';
  return legal.find((m) => m.from === from && m.flags.includes(flag));
}

/**
 * Turn a board gesture (from → to) into a legal move, or null.
 * chess.js decides legality; this only maps the gesture onto its move list.
 */
export function resolveUserMove(
  key: PositionKey,
  from: string,
  to: string,
  options: ResolveOptions = {},
): ResolvedMove | null {
  let legal: Move[];
  try {
    legal = chessFromKey(key).moves({ verbose: true });
  } catch {
    return null;
  }
  const direct = legal.filter((m) => m.from === from && m.to === to);
  if (direct.length === 0) {
    const castle = castlingByRookDrop(key, from, to, legal);
    return castle ? toResolved(key, castle) : null;
  }
  if (direct.length === 1) return toResolved(key, direct[0]);

  // Several moves share from/to: a promotion. Pick by piece, or by the repertoire if it is unambiguous.
  if (options.promotion) {
    const chosen = direct.find((m) => m.promotion === options.promotion);
    return chosen ? toResolved(key, chosen) : null;
  }
  const inRepertoire = direct.filter((m) => options.repertoireUcis?.includes(m.lan));
  return inRepertoire.length === 1 ? toResolved(key, inRepertoire[0]) : null;
}

/** Apply a SAN move (strict: ambiguous or over-disambiguated SAN is rejected); null if illegal. */
const SAN_CACHE_LIMIT = 20000;
const sanCache = new Map<string, ResolvedMove | null>();

/** Memoised: big PGN files replay the same opening prefixes over and over. */
export function applySan(key: PositionKey, san: string): ResolvedMove | null {
  const cacheKey = `${key}|${san}`;
  const hit = sanCache.get(cacheKey);
  if (hit !== undefined) return hit;
  const result = applySanUncached(key, san);
  if (sanCache.size >= SAN_CACHE_LIMIT) sanCache.clear();
  sanCache.set(cacheKey, result);
  return result;
}

function applySanUncached(key: PositionKey, san: string): ResolvedMove | null {
  try {
    const chess = chessFromKey(key);
    const m = chess.move(san, { strict: true });
    return { san: m.san, uci: m.lan, from: m.from, to: m.to, nextFen: toPositionKey(chess.fen()) };
  } catch {
    return null;
  }
}

/** Apply a UCI move such as e2e4 or e7e8q; null if illegal. */
export function applyUci(key: PositionKey, uci: string): ResolvedMove | null {
  if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci)) return null;
  try {
    const chess = chessFromKey(key);
    const m = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    return { san: m.san, uci: m.lan, from: m.from, to: m.to, nextFen: toPositionKey(chess.fen()) };
  } catch {
    return null;
  }
}

export function uciSquares(uci: string): { from: Square; to: Square } {
  return { from: uci.slice(0, 2) as Square, to: uci.slice(2, 4) as Square };
}
