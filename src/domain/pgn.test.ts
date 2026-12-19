import { describe, expect, it } from 'vitest';
import { chessFromKey, toPositionKey, START_KEY } from './fen';
import { applySan } from './moves';
import { parsePgn, tokenizePgn } from './pgn';
import { movesAt } from './repertoire';

function parseOk(pgn: string, side: 'w' | 'b' = 'w') {
  const r = parsePgn(pgn, side, 'Test');
  if (!r.ok) throw new Error(`${r.error.kind}: ${r.error.message}`);
  return r.value;
}

function parseErr(pgn: string) {
  const r = parsePgn(pgn, 'w', 'Test');
  if (r.ok) throw new Error('expected a parse error');
  return r.error;
}

function play(sans: string[], from = START_KEY) {
  let k = from;
  for (const s of sans) k = applySan(k, s)!.nextFen;
  return k;
}

describe('tokenizePgn', () => {
  it('splits parens that touch moves and drops move numbers, NAGs and results', () => {
    const r = tokenizePgn('1. e4 e5 $1 (1... c5!? 2. Nf3) 2. Nf3 1-0');
    expect(r.ok && r.value.map((t) => (t.type === 'move' ? t.text : t.type))).toEqual([
      'e4', 'e5', 'open', 'c5', 'Nf3', 'close', 'Nf3', 'result',
    ]);
  });

  it('reads "1.e4" without a space and skips ";" comments', () => {
    const r = tokenizePgn('1.e4 ; rest of line\n1...e5');
    expect(r.ok && r.value.filter((t) => t.type === 'move')).toHaveLength(2);
  });
});

describe('parsePgn', () => {
  it('builds a simple main line', () => {
    const rep = parseOk('1. e4 e5 2. Nf3 Nc6');
    expect(rep.side).toBe('w');
    expect(rep.startFen).toBe(START_KEY);
    expect(Object.keys(rep.movesByFen)).toHaveLength(4);
    expect(movesAt(rep, START_KEY)[0]).toMatchObject({ san: 'e4', uci: 'e2e4' });
  });

  it('stores each node with a consistent nextFen', () => {
    const rep = parseOk('1. e4 e5 2. Nf3');
    for (const nodes of Object.values(rep.movesByFen)) {
      for (const n of nodes) expect(applySan(n.fen, n.san)?.nextFen).toBe(n.nextFen);
    }
  });

  it('handles nested variations to depth three', () => {
    const rep = parseOk('1. e4 e5 (1... c5 2. Nf3 (2. Nc3 Nc6 (2... d6)) 2... d6) 2. Nf3');
    const afterE4 = play(['e4']);
    expect(movesAt(rep, afterE4).map((n) => n.san).sort()).toEqual(['c5', 'e5']);
    const afterC5 = play(['e4', 'c5']);
    expect(movesAt(rep, afterC5).map((n) => n.san).sort()).toEqual(['Nc3', 'Nf3']);
    const afterNc3 = play(['e4', 'c5', 'Nc3']);
    expect(movesAt(rep, afterNc3).map((n) => n.san).sort()).toEqual(['Nc6', 'd6']);
  });

  it('allows several sibling variations on one move', () => {
    const rep = parseOk('1. e4 e5 (1... c5) (1... e6) (1... c6) 2. Nf3');
    expect(movesAt(rep, play(['e4']))).toHaveLength(4);
  });

  it('continues the main line after a variation', () => {
    const rep = parseOk('1. e4 e5 (1... c5) 2. Nf3 Nc6');
    expect(movesAt(rep, play(['e4', 'e5']))[0].san).toBe('Nf3');
    expect(movesAt(rep, play(['e4', 'e5', 'Nf3']))[0].san).toBe('Nc6');
  });

  it('attaches comments to the move they follow, including inside variations', () => {
    const rep = parseOk('1. e4 {King pawn.} e5 (1... c5 {The Sicilian.}) 2. Nf3');
    expect(movesAt(rep, START_KEY)[0].comment).toBe('King pawn.');
    expect(movesAt(rep, play(['e4'])).find((n) => n.san === 'c5')?.comment).toBe('The Sicilian.');
    expect(movesAt(rep, play(['e4'])).find((n) => n.san === 'e5')?.comment).toBeUndefined();
  });

  it('merges comments for a move reached twice', () => {
    const rep = parseOk('1. e4 {A.} e5 (1... c5) 2. Nf3 *\n\n1. e4 {B.} e5');
    expect(movesAt(rep, START_KEY)).toHaveLength(1);
    expect(movesAt(rep, START_KEY)[0].comment).toBe('A. B.');
  });

  it('ignores annotation glyphs, NAGs, check marks and move numbers', () => {
    const rep = parseOk('1.e4! e5?! $2 2.Nf3 Nc6 3.Bb5+ a6 4.Ba4 1/2-1/2');
    expect(Object.keys(rep.movesByFen)).toHaveLength(7);
  });

  it('accepts zeros for castling', () => {
    const rep = parseOk('[FEN "r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1"]\n1. 0-0 0-0-0');
    expect(movesAt(rep, rep.startFen)[0]).toMatchObject({ san: 'O-O', uci: 'e1g1' });
    expect(movesAt(rep, play(['O-O'], rep.startFen))[0]).toMatchObject({ san: 'O-O-O', uci: 'e8c8' });
  });

  it('plays castling in a real opening line', () => {
    const rep = parseOk('1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. O-O Nf6 5. d3 O-O');
    const k = play(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5']);
    expect(movesAt(rep, k)[0].uci).toBe('e1g1');
  });

  it('plays en passant inside a line and refuses it when late', () => {
    const rep = parseOk('1. e4 a6 2. e5 d5 3. exd6');
    expect(movesAt(rep, play(['e4', 'a6', 'e5', 'd5']))[0].uci).toBe('e5d6');
    expect(parseErr('1. e4 a6 2. e5 d5 3. h3 h6 4. exd6').kind).toBe('illegal-move');
  });

  it('plays promotions and under-promotions', () => {
    const rep = parseOk('[FEN "3k4/4P3/8/8/8/8/8/4K3 w - - 0 1"]\n1. e8=Q+ (1. e8=N)');
    expect(movesAt(rep, rep.startFen).map((n) => n.uci).sort()).toEqual(['e7e8n', 'e7e8q']);
  });

  it('merges transpositions into one position key', () => {
    const rep = parseOk('1. e4 (1. Nf3 Nf6 2. e4) 1... Nf6 2. Nf3 d5');
    const meet = play(['e4', 'Nf6', 'Nf3']);
    expect(meet).toBe(play(['Nf3', 'Nf6', 'e4']));
    expect(movesAt(rep, meet).map((n) => n.san)).toEqual(['d5']);
  });

  it('honours a FEN header and games sharing it', () => {
    const fen = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1';
    const rep = parseOk(`[FEN "${fen}"]\n1... e5`);
    expect(rep.startFen).toBe(toPositionKey(fen));
    expect(chessFromKey(rep.startFen).turn()).toBe('b');
  });

  it('restarts at the start position after a result, even without headers', () => {
    const rep = parseOk('1. e4 e5 1-0 1. d4 d5 0-1');
    expect(movesAt(rep, START_KEY).map((n) => n.san).sort()).toEqual(['d4', 'e4']);
  });

  it('reads several games, each from the start position', () => {
    const rep = parseOk('[Event "A"]\n\n1. e4 e5 1-0\n\n[Event "B"]\n\n1. d4 d5 0-1');
    expect(movesAt(rep, START_KEY).map((n) => n.san).sort()).toEqual(['d4', 'e4']);
  });
});

describe('parsePgn errors', () => {
  it('rejects empty input and move-less PGN', () => {
    expect(parseErr('').kind).toBe('empty');
    expect(parseErr('[Event "x"]\n\n*').kind).toBe('empty');
  });

  it('reports an illegal move with its ply and token', () => {
    const e = parseErr('1. e4 e5 2. Ke3');
    expect(e).toMatchObject({ kind: 'illegal-move', token: 'Ke3', ply: 3 });
  });

  it('rejects a move for the wrong side', () => {
    expect(parseErr('1. e4 e4').kind).toBe('illegal-move');
  });

  it('rejects moves that ignore check or walk into it', () => {
    expect(parseErr('[FEN "4k3/8/8/8/8/8/4r3/4K2R w - - 0 1"]\n1. Rh5').kind).toBe('illegal-move');
    expect(parseErr('[FEN "4k3/8/8/8/8/8/3r4/4K3 w - - 0 1"]\n1. Kd1').kind).toBe('illegal-move');
  });

  it('rejects a variation left open at the end of a game', () => {
    expect(parseErr('1. e4 e5 (1... c5 *').kind).toBe('unbalanced-parens');
  });

  it('rejects ambiguous SAN', () => {
    expect(parseErr('[FEN "4k3/8/8/8/8/5N2/8/1N2K3 w - - 0 1"]\n1. Nd2').kind).toBe('illegal-move');
  });

  it('rejects unbalanced parentheses', () => {
    expect(parseErr('1. e4 e5 (1... c5').kind).toBe('unbalanced-parens');
    expect(parseErr('1. e4 e5) 2. Nf3').kind).toBe('unbalanced-parens');
  });

  it('rejects a variation with no move before it', () => {
    expect(parseErr('(1. e4) 1. d4').kind).toBe('variation-without-move');
  });

  it('rejects an unterminated comment', () => {
    expect(parseErr('1. e4 {oops e5').kind).toBe('unterminated-comment');
  });

  it('rejects a bad FEN header', () => {
    expect(parseErr('[FEN "nonsense"]\n1. e4').kind).toBe('invalid-fen');
  });

  it('rejects castling from the zero spelling when it is illegal', () => {
    expect(parseErr('1. 0-0').kind).toBe('illegal-move');
  });
});

describe('lichess study comments', () => {
  const study = `[Event "Study: Chapter 1"]
[ChapterName "Ruy"]

{ Intro to the chapter. } 1. e4 { [%clk 0:03:00] King's pawn. [%cal Ge2e4] } e5 { [%eval 0.3] } 2. Nf3 (2. Bc4 { [%csl Gf7] Bishop's Opening. }) 2... Nc6 *`;

  it('keeps prose and strips [%...] commands', () => {
    const r = parsePgn(study, 'w', 'study');
    if (!r.ok) throw new Error(r.error.message);
    const e4 = r.value.movesByFen[r.value.startFen]?.[0];
    expect(e4?.comment).toBe("Intro to the chapter. King's pawn.");
    const all = Object.values(r.value.movesByFen).flat();
    expect(all.find((n) => n.san === 'e5')?.comment).toBeUndefined();
    expect(all.find((n) => n.san === 'Bc4')?.comment).toBe("Bishop's Opening.");
  });

  it('attaches a comment placed before a variation to its first move', () => {
    const r = parsePgn('1. e4 e5 2. Nf3 ({ Alternative. } 2. Bc4) 2... Nc6 *', 'w', 'x');
    if (!r.ok) throw new Error(r.error.message);
    const all = Object.values(r.value.movesByFen).flat();
    expect(all.find((n) => n.san === 'Bc4')?.comment).toBe('Alternative.');
  });
});
