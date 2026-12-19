import { describe, expect, it } from 'vitest';
import { fullFenFromKey, sideToMove, START_FEN, START_KEY, toPositionKey } from './fen';

describe('toPositionKey', () => {
  it('keeps only the first four fields', () => {
    expect(toPositionKey(START_FEN)).toBe('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -');
    expect(START_KEY.split(' ')).toHaveLength(4);
  });

  it('ignores the halfmove and fullmove counters so transpositions share a key', () => {
    const a = toPositionKey('rnbqkbnr/pppppppp/8/8/8/5N2/PPPPPPPP/RNBQKB1R b KQkq - 1 1');
    const b = toPositionKey('rnbqkbnr/pppppppp/8/8/8/5N2/PPPPPPPP/RNBQKB1R b KQkq - 17 9');
    expect(a).toBe(b);
  });

  it('drops an en passant square when no pawn can capture on it', () => {
    const key = toPositionKey('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1');
    expect(key.split(' ')[3]).toBe('-');
  });

  it('keeps an en passant square when the capture is legal', () => {
    const key = toPositionKey('rnbqkbnr/ppp1pppp/8/8/3pP3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 3');
    expect(key.split(' ')[3]).toBe('e3');
  });

  it('rejects a FEN with too few fields', () => {
    expect(() => toPositionKey('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w')).toThrow();
  });
});

describe('helpers', () => {
  it('reads the side to move', () => {
    expect(sideToMove(START_KEY)).toBe('w');
    expect(sideToMove('8/8/8/8/8/8/8/K6k b - -')).toBe('b');
  });

  it('rebuilds a loadable FEN from a key', () => {
    expect(fullFenFromKey(START_KEY)).toBe(START_FEN);
  });
});
