import { describe, expect, it } from 'vitest';
import { START_KEY } from './fen';
import { parsePgn } from './pgn';
import { addMove, countMoves, createRepertoire, guessUserSide, isRepertoireMove, movesAt, userPositions } from './repertoire';
import type { Side } from './types';

const parse = (pgn: string, side: Side = 'w') => {
  const r = parsePgn(pgn, side, 'T');
  if (!r.ok) throw new Error(r.error.message);
  return r.value;
};

describe('addMove', () => {
  it('dedupes by uci and merges comments', () => {
    const rep = createRepertoire('r', 'R', 'w', START_KEY);
    const node = { fen: START_KEY, san: 'e4', uci: 'e2e4', nextFen: 'x' };
    addMove(rep, { ...node, comment: 'One.' });
    addMove(rep, { ...node, comment: 'Two.' });
    addMove(rep, { ...node, comment: 'Two.' });
    expect(movesAt(rep, START_KEY)).toHaveLength(1);
    expect(movesAt(rep, START_KEY)[0].comment).toBe('One. Two.');
  });
});

describe('queries', () => {
  const rep = parse('1. e4 e5 (1... c5) 2. Nf3 Nc6');

  it('lists only positions where the user is to move', () => {
    expect(userPositions(rep)).toHaveLength(2);
  });

  it('knows which moves are in the repertoire', () => {
    expect(isRepertoireMove(rep, START_KEY, 'e2e4')).toBe(true);
    expect(isRepertoireMove(rep, START_KEY, 'd2d4')).toBe(false);
    expect(movesAt(rep, 'nowhere')).toEqual([]);
    expect(countMoves(rep)).toBe(5);
  });
});

describe('guessUserSide', () => {
  it('picks White when Black is the side that branches', () => {
    expect(guessUserSide(parse('1. e4 e5 (1... c5) (1... e6) 2. Nf3 Nc6 (2... d6)'))).toBe('w');
  });

  it('picks Black when White is the side that branches', () => {
    expect(guessUserSide(parse('1. e4 c6 2. d4 (2. Nf3) (2. c4) d5'))).toBe('b');
  });

  it('defaults to White on a tie', () => {
    expect(guessUserSide(parse('1. e4 e5'))).toBe('w');
  });
});
