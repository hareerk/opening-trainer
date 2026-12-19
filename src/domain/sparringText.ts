import type { GameResult, SparringMove } from './sparring';
import type { Side } from './types';

export interface MoveLabel {
  /** "12." before a White move, "12..." before a Black move that opens a line, "" otherwise. */
  number: string;
  san: string;
  by: SparringMove['by'];
}

/** Number the moves of a game from its start position (which may be mid-game, with Black to move). */
export function labelMoves(startFen: string, moves: readonly SparringMove[]): MoveLabel[] {
  const parts = startFen.split(' ');
  let moveNo = Number.parseInt(parts[5] ?? '1', 10);
  if (!Number.isFinite(moveNo) || moveNo < 1) moveNo = 1;
  let white = parts[1] !== 'b';
  return moves.map((m, i) => {
    const number = white ? `${moveNo}.` : i === 0 ? `${moveNo}...` : '';
    const label = { number, san: m.san, by: m.by };
    if (!white) moveNo++;
    white = !white;
    return label;
  });
}

export function describeResult(result: GameResult, userSide: Side): string {
  if (result.kind === 'draw') {
    switch (result.reason) {
      case 'stalemate':
        return 'Draw by stalemate';
      case 'repetition':
        return 'Draw by repetition';
      case 'fifty-move':
        return 'Draw by the fifty-move rule';
      case 'insufficient-material':
        return 'Draw: not enough material to mate';
      default:
        return 'Draw';
    }
  }
  const youWon = result.winner === userSide;
  if (result.kind === 'resigned') return youWon ? 'The engine resigned' : 'You resigned';
  return youWon ? 'You won by checkmate' : 'The engine won by checkmate';
}

/** Rough label for an Elo, to make the slider mean something. */
export function eloLabel(elo: number): string {
  if (elo < 1500) return 'Beginner';
  if (elo < 1800) return 'Club player';
  if (elo < 2200) return 'Strong club player';
  if (elo < 2600) return 'Master';
  return 'Grandmaster';
}
