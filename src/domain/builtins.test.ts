import { describe, expect, it } from 'vitest';
import { BUILTIN_SOURCES } from './builtins';
import { chessFromKey, START_KEY, sideToMove } from './fen';
import { parsePgn } from './pgn';
import { countMoves, movesAt, userPositions } from './repertoire';
import { checkRepertoireIntegrity } from './repertoireIntegrity';
import type { Repertoire } from './types';

function load(id: string): Repertoire {
  const src = BUILTIN_SOURCES.find((s) => s.id === id);
  if (!src) throw new Error(`Missing built-in repertoire "${id}"`);
  const r = parsePgn(src.pgn, src.side, src.name, src.id);
  if (!r.ok) throw new Error(`${src.name}: ${r.error.kind} ${r.error.message} (ply ${r.error.ply}, ${r.error.token})`);
  return r.value;
}

const EXPECTED = [
  { id: 'vienna-white', side: 'w', first: 'e4', minUser: 8 },
  { id: 'english-white', side: 'w', first: 'c4', minUser: 8 },
  { id: 'caro-kann-black', side: 'b', first: 'c6', minUser: 8 },
] as const;

describe('built-in repertoires', () => {
  it('ships exactly the three expected repertoires', () => {
    expect(BUILTIN_SOURCES.map((s) => s.id).sort()).toEqual(EXPECTED.map((e) => e.id).sort());
  });

  describe.each(EXPECTED)('$id', ({ id, side, first, minUser }) => {
    const rep = () => load(id);

    it('parses with every move legal (chess.js, strict SAN)', () => {
      expect(rep().side).toBe(side);
    });

    it('passes the integrity check: legal moves, correct UCI and positions, all reachable', () => {
      expect(checkRepertoireIntegrity(rep())).toEqual([]);
    });

    it('starts with the opening move that names it', () => {
      const r = rep();
      const start = side === 'w' ? movesAt(r, START_KEY) : movesAt(r, Object.keys(r.movesByFen).find((k) => sideToMove(k) === 'b')!);
      expect(start.map((n) => n.san)).toContain(first);
    });

    it('has enough user positions to drill', () => {
      expect(userPositions(rep()).length).toBeGreaterThanOrEqual(minUser);
    });

    it('covers several opponent replies somewhere', () => {
      const r = rep();
      const branching = Object.entries(r.movesByFen).filter(([k, n]) => sideToMove(k) !== r.side && n.length >= 2);
      expect(branching.length).toBeGreaterThanOrEqual(2);
    });

    it('always gives the user an answer to an opponent move, except where a line ends on the user\'s move', () => {
      const r = rep();
      for (const nodes of Object.values(r.movesByFen)) {
        for (const n of nodes) {
          const opponentJustMoved = sideToMove(n.nextFen) === r.side;
          if (opponentJustMoved) expect(movesAt(r, n.nextFen).length, `${n.san} leaves the user without a reply`).toBeGreaterThan(0);
        }
      }
    });

    it('explains its ideas with comments', () => {
      const r = rep();
      const commented = Object.values(r.movesByFen).flat().filter((n) => n.comment);
      expect(commented.length).toBeGreaterThanOrEqual(5);
      expect(countMoves(r)).toBeGreaterThan(minUser);
    });
  });
});

describe('special moves in the built-in repertoires', () => {
  const nodesOf = (id: string) => Object.values(load(id).movesByFen).flat();
  const flagsOf = (n: { fen: string; san: string }) =>
    chessFromKey(n.fen).moves({ verbose: true }).find((m) => m.san === n.san)?.flags ?? '';

  it('Vienna contains a genuine en passant capture (exf6)', () => {
    const ep = nodesOf('vienna-white').filter((n) => n.san === 'exf6');
    expect(ep).toHaveLength(1);
    expect(flagsOf(ep[0])).toContain('e');
    expect(ep[0].uci).toBe('e5f6');
  });

  it.each(['vienna-white', 'english-white', 'caro-kann-black'])('%s contains castling stored as a king move', (id) => {
    const castles = nodesOf(id).filter((n) => n.san === 'O-O' || n.san === 'O-O-O');
    expect(castles.length).toBeGreaterThan(0);
    for (const n of castles) {
      expect(['e1g1', 'e1c1', 'e8g8', 'e8c8']).toContain(n.uci);
      expect(flagsOf(n)).toMatch(/[kq]/);
    }
  });
});
