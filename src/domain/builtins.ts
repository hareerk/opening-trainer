import { parsePgn } from './pgn';
import type { PgnSource, Repertoire } from './types';

export type BuiltinSource = PgnSource;

const VIENNA = `
[Event "Vienna Game (White)"]

1. e4 e5 2. Nc3 {The Vienna Game: guard e4, keep the f-pawn free to advance and decide later where the king knight goes.}
2... Nf6
  (2... Nc6 3. Bc4 {Aim the bishop at f7.} Nf6
    (3... Bc5 4. Nf3 d6 5. d3 Nf6 6. Bg5 {Pin the knight and keep a solid centre.})
   4. d3 Bb4 5. Ne2 {The knight on c3 is pinned, so develop the other one.} d5 6. exd5 Nxd5 7. O-O {Castle and keep the pieces active.})
  (2... Bc5 3. Nf3 d6 4. Na4 {Trade off the strong bishop.} Bb6 5. Nxb6 axb6 6. d4 {Take the centre.})
3. f4 {The Vienna Gambit: strike at the centre at once.}
  (3. Bc4 Nxe4 4. Qh5 {Attack f7 and e5 together.} Nd6 5. Bb3 Nc6 6. Nb5 g6 7. Qf3 f5 8. Qd5 Qe7 9. Nxc7+ Kd8 10. Nxa8 {The Frankenstein-Dracula line: sharp, and good to know.})
3... d5 {Black counters in the centre.}
  (3... exf4 4. e5 {Gain time against the knight.} Qe7 5. Qe2 Ng8 6. Nf3 {Develop first, regain the f4 pawn later.})
4. fxe5 Nxe4 5. Nf3 {Develop and prepare d4.} Be7 6. d4 O-O 7. Bd3 f5 8. exf6 {En passant: the e5 pawn takes the f5 pawn as if it had moved one square.} Nxf6 9. O-O {White has the healthier pawn structure.}
`;

const ENGLISH = `
[Event "English Opening (White)"]

1. c4 {The English: fight for d5 from the flank and keep the centre flexible.} e5 {The reversed Sicilian.}
  (1... Nf6 2. Nc3 e5 3. Nf3 Nc6 4. g3 {This transposes into the main line below.})
  (1... c5 2. Nf3 Nf6 3. g3 b6 4. Bg2 Bb7 5. O-O e6 6. Nc3 Be7 7. d4 {Open the centre while the pieces are ready.} cxd4 8. Qxd4 d6 9. Rd1 {Rook to the file, pressure on d6.})
  (1... e6 2. Nc3 d5 3. cxd5 exd5 4. d4 Nf6 5. Bg5 Be7 6. e3 O-O 7. Bd3 Nbd7 8. Nf3 {A Queen's Gambit style set-up.})
2. Nc3 Nf6
  (2... Nc6 3. g3 g6 4. Bg2 Bg7 5. e3 d6 6. Nge2 {Solid and flexible: f3 and d4 come next.})
3. Nf3 Nc6 4. g3 {Prepare Bg2 and pressure on the long diagonal.} d5
  (4... Bb4 5. Nd5 {Trade the pinned knight on our terms.} Nxd5 6. cxd5 Nd4 7. Nxd4 exd4 8. Qb3 Bc5 9. Bg2 {Develop; the d4 pawn is weak.})
5. cxd5 Nxd5 6. Bg2 Nb6 7. O-O Be7 8. a3 {Make room for b4.} O-O 9. b4 {Gain queenside space.}
`;

const CARO_KANN = `
[Event "Caro-Kann Defence (Black)"]

1. e4 c6 {The Caro-Kann: prepare ...d5 while keeping the light-squared bishop free.}
2. d4
  (2. c4 d5 3. exd5 cxd5 4. cxd5 Nf6 5. Nc3 Nxd5 6. Nf3 Nc6 {The Panov: develop quickly against the isolated d4 pawn.})
  (2. Nc3 d5 3. Nf3 Bg4 4. h3 Bxf3 5. Qxf3 e6 {Solid; the bishop pair is worth less than the structure.})
2... d5 {Challenge the centre.}
3. Nc3
  (3. e5 Bf5 {Get the bishop out before ...e6.} 4. Nf3 e6 5. Be2 c5 6. O-O Nc6 {Attack the d4 pawn.})
  (3. exd5 cxd5 4. Bd3 Nc6 5. c3 Nf6 6. Bf4 g6 7. Nf3 Bg7 8. Nbd2 O-O 9. h3 Bf5 {Trade off White's good bishop.})
3... dxe4 4. Nxe4 Bf5 {The classical main line: the bishop leaves the pawn chain before e6.}
  (4... Nd7 5. Ng5 Ngf6 6. Bd3 e6 7. N1f3 Bd6 8. Qe2 h6 9. Ne4 Nxe4 10. Qxe4 Qc7 {Karpov's set-up: solid and hard to attack.})
5. Ng3 Bg6 6. h4 h6 7. Nf3 Nd7 8. h5 Bh7 9. Bd3 Bxd3 10. Qxd3 e6 {Black is solid, with ...Ngf6 and ...Qc7 to follow.}
`;

export const BUILTIN_SOURCES: BuiltinSource[] = [
  { id: 'vienna-white', name: 'Vienna Game', side: 'w', pgn: VIENNA },
  { id: 'english-white', name: 'English Opening', side: 'w', pgn: ENGLISH },
  { id: 'caro-kann-black', name: 'Caro-Kann Defence', side: 'b', pgn: CARO_KANN },
];

/** Parse every built-in PGN. The test suite guarantees these parse; a failure here is a programming error. */
export function loadBuiltinRepertoires(): Repertoire[] {
  return BUILTIN_SOURCES.map((s) => {
    const result = parsePgn(s.pgn, s.side, s.name, s.id);
    if (!result.ok) throw new Error(`Built-in "${s.name}" is invalid: ${result.error.message}`);
    return result.value;
  });
}
