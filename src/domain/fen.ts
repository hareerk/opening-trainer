import { Chess } from 'chess.js';
import type { PositionKey, Side } from './types';

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

/** Keep the en passant square only if some legal move actually captures en passant. */
function normaliseEnPassant(board: string, turn: string, castling: string, ep: string): string {
  if (ep === '-') return '-';
  try {
    const chess = new Chess(`${board} ${turn} ${castling} ${ep} 0 1`);
    const usable = chess.moves({ verbose: true }).some((m) => m.flags.includes('e'));
    return usable ? ep : '-';
  } catch {
    return '-';
  }
}

/** First four FEN fields, with the en passant field normalised so transpositions share one key. */
export function toPositionKey(fen: string): PositionKey {
  const parts = fen.trim().split(/\s+/);
  if (parts.length < 4) throw new Error(`Invalid FEN: "${fen}"`);
  const [board, turn, castling, ep] = parts;
  return [board, turn, castling, normaliseEnPassant(board, turn, castling, ep)].join(' ');
}

export function fullFenFromKey(key: PositionKey): string {
  return `${key} 0 1`;
}

export function chessFromKey(key: PositionKey): Chess {
  return new Chess(fullFenFromKey(key));
}

export function sideToMove(key: PositionKey): Side {
  return key.split(' ')[1] === 'b' ? 'b' : 'w';
}

export const START_KEY: PositionKey = toPositionKey(START_FEN);
