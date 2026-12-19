import { describe, expect, it } from 'vitest';
import { toPositionKey } from './fen';
import { applySan, applyUci, resolveUserMove } from './moves';

const key = (fen: string) => toPositionKey(fen);
const CASTLE_BOTH = key('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');

describe('castling', () => {
  it('stores white castling as e1g1 / e1c1', () => {
    expect(applySan(CASTLE_BOTH, 'O-O')?.uci).toBe('e1g1');
    expect(applySan(CASTLE_BOTH, 'O-O-O')?.uci).toBe('e1c1');
  });

  it('stores black castling as e8g8 / e8c8', () => {
    const k = key('r3k2r/8/8/8/8/8/8/R3K2R b KQkq - 0 1');
    expect(applySan(k, 'O-O')?.uci).toBe('e8g8');
    expect(applySan(k, 'O-O-O')?.uci).toBe('e8c8');
  });

  it('drops that side\'s castling rights afterwards', () => {
    expect(applySan(CASTLE_BOTH, 'O-O')?.nextFen).toBe('r3k2r/8/8/8/8/8/8/R4RK1 b kq -');
    expect(applySan(CASTLE_BOTH, 'O-O-O')?.nextFen).toBe('r3k2r/8/8/8/8/8/8/2KR3R b kq -');
  });

  it('is rejected when the rights are gone', () => {
    expect(applySan(key('r3k2r/8/8/8/8/8/8/R3K2R w kq - 0 1'), 'O-O')).toBeNull();
  });

  it('is rejected while in check', () => {
    expect(applySan(key('r3k2r/8/8/8/8/8/4r3/R3K2R w KQkq - 0 1'), 'O-O')).toBeNull();
  });

  it('is rejected when the king passes through an attacked square, but the other side still works', () => {
    const k = key('4kr2/8/8/8/8/8/8/R3K2R w KQ - 0 1');
    expect(applySan(k, 'O-O')).toBeNull();
    expect(applySan(k, 'O-O-O')?.uci).toBe('e1c1');
  });

  it('is rejected when a piece is in the way', () => {
    expect(applySan(key('r3k2r/8/8/8/8/8/8/RN2K2R w KQkq - 0 1'), 'O-O-O')).toBeNull();
  });

  it('accepts a king dropped on its own rook as castling', () => {
    expect(resolveUserMove(CASTLE_BOTH, 'e1', 'h1')?.uci).toBe('e1g1');
    expect(resolveUserMove(CASTLE_BOTH, 'e1', 'a1')?.uci).toBe('e1c1');
  });

  it('accepts the normal two-square king move', () => {
    expect(resolveUserMove(CASTLE_BOTH, 'e1', 'g1')?.san).toBe('O-O');
  });

  it('does not treat a king-on-rook drop as castling when castling is illegal', () => {
    expect(resolveUserMove(key('r3k2r/8/8/8/8/8/8/R3K2R w kq - 0 1'), 'e1', 'h1')).toBeNull();
  });
});

describe('en passant', () => {
  const afterD5 = (() => {
    let k = toPositionKey('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
    for (const san of ['e4', 'a6', 'e5', 'd5']) k = applySan(k, san)!.nextFen;
    return k;
  })();

  it('keeps the ep square in the key when a capture is available', () => {
    expect(afterD5.split(' ')[3]).toBe('d6');
  });

  it('allows exd6 immediately and removes the captured pawn', () => {
    const m = applySan(afterD5, 'exd6');
    expect(m?.uci).toBe('e5d6');
    expect(m?.nextFen.split(' ')[0]).toBe('rnbqkbnr/1pp1pppp/p2P4/8/8/8/PPPP1PPP/RNBQKBNR');
  });

  it('resolves the diagonal pawn move as en passant from the board', () => {
    expect(resolveUserMove(afterD5, 'e5', 'd6')?.san).toBe('exd6');
  });

  it('rejects exd6 one move too late', () => {
    const later = applySan(applySan(afterD5, 'h3')!.nextFen, 'h6')!.nextFen;
    expect(applySan(later, 'exd6')).toBeNull();
    expect(later.split(' ')[3]).toBe('-');
  });

  it('merges positions that differ only by an unusable ep square', () => {
    const viaE4 = applySan(toPositionKey('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'), 'e4')!.nextFen;
    const raw = toPositionKey('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1');
    expect(raw).toBe(viaE4);
  });
});

describe('promotion', () => {
  const PROMO = key('3k4/4P3/8/8/8/8/8/4K3 w - - 0 1');

  it('stores promotions with the piece letter', () => {
    expect(applySan(PROMO, 'e8=Q+')?.uci).toBe('e7e8q');
    expect(applySan(PROMO, 'e8=N')?.uci).toBe('e7e8n');
  });

  it('keeps under-promotions distinct from queening', () => {
    expect(applySan(PROMO, 'e8=R+')?.uci).not.toBe(applySan(PROMO, 'e8=Q+')?.uci);
  });

  it('handles capture promotions', () => {
    const k = key('3rk3/4P3/8/8/8/8/8/4K3 w - - 0 1');
    expect(applySan(k, 'exd8=N')?.uci).toBe('e7d8n');
  });

  it('needs a piece choice from the board unless the repertoire decides', () => {
    expect(resolveUserMove(PROMO, 'e7', 'e8')).toBeNull();
    expect(resolveUserMove(PROMO, 'e7', 'e8', { promotion: 'n' })?.uci).toBe('e7e8n');
    expect(resolveUserMove(PROMO, 'e7', 'e8', { repertoireUcis: ['e7e8q'] })?.uci).toBe('e7e8q');
    expect(resolveUserMove(PROMO, 'e7', 'e8', { repertoireUcis: ['e7e8q', 'e7e8n'] })).toBeNull();
  });

  it('applies UCI promotions', () => {
    expect(applyUci(PROMO, 'e7e8q')?.san).toMatch(/^e8=Q/);
  });
});

describe('legality', () => {
  const start = toPositionKey('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');

  it('rejects illegal drops', () => {
    expect(resolveUserMove(start, 'e2', 'e5')).toBeNull();
    expect(resolveUserMove(start, 'e7', 'e5')).toBeNull();
    expect(resolveUserMove(start, 'a1', 'a5')).toBeNull();
    expect(resolveUserMove(start, 'e4', 'e5')).toBeNull();
  });

  it('rejects moves that leave the king in check', () => {
    const pinned = key('4k3/8/8/8/8/8/4r3/4K2R w - - 0 1');
    expect(resolveUserMove(pinned, 'h1', 'h5')).toBeNull();
  });

  it('rejects malformed UCI', () => {
    expect(applyUci(start, 'e2e9')).toBeNull();
    expect(applyUci(start, 'zz')).toBeNull();
  });

  it('rejects ambiguous SAN', () => {
    expect(applySan(key('4k3/8/8/8/8/5N2/8/1N2K3 w - - 0 1'), 'Nd2')).toBeNull();
    expect(applySan(key('4k3/8/8/8/8/5N2/8/1N2K3 w - - 0 1'), 'Nbd2')?.uci).toBe('b1d2');
  });
});
