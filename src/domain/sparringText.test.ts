import { describe, expect, it } from 'vitest';
import { START_FEN } from './fen';
import type { SparringMove } from './sparring';
import { describeResult, eloLabel, labelMoves } from './sparringText';

const mv = (san: string, by: 'you' | 'engine', ply: number): SparringMove => ({ ply, by, san, uci: '', fenBefore: '', fenAfter: '' });

describe('labelMoves', () => {
  it('numbers White moves and leaves Black replies bare', () => {
    const l = labelMoves(START_FEN, [mv('e4', 'you', 1), mv('e5', 'engine', 2), mv('Nf3', 'you', 3)]);
    expect(l.map((x) => x.number)).toEqual(['1.', '', '2.']);
    expect(l.map((x) => x.by)).toEqual(['you', 'engine', 'you']);
  });

  it('starts with "12..." when the game begins with Black to move, from the FEN\'s move number', () => {
    const l = labelMoves('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 12', [mv('e5', 'engine', 1), mv('Nf3', 'you', 2), mv('Nc6', 'engine', 3)]);
    expect(l.map((x) => x.number)).toEqual(['12...', '13.', '']);
  });

  it('copes with a 4-field key and an empty game', () => {
    expect(labelMoves('8/8/8/8/8/8/8/8 w - -', [mv('Ka2', 'you', 1)])[0].number).toBe('1.');
    expect(labelMoves(START_FEN, [])).toEqual([]);
  });
});

describe('describeResult', () => {
  it('speaks from your point of view', () => {
    expect(describeResult({ kind: 'checkmate', winner: 'w' }, 'w')).toBe('You won by checkmate');
    expect(describeResult({ kind: 'checkmate', winner: 'w' }, 'b')).toBe('The engine won by checkmate');
    expect(describeResult({ kind: 'resigned', winner: 'b' }, 'w')).toBe('You resigned');
    expect(describeResult({ kind: 'draw', reason: 'repetition' }, 'w')).toBe('Draw by repetition');
    expect(describeResult({ kind: 'draw', reason: 'stalemate' }, 'b')).toBe('Draw by stalemate');
    expect(describeResult({ kind: 'draw', reason: 'fifty-move' }, 'b')).toContain('fifty');
    expect(describeResult({ kind: 'draw', reason: 'insufficient-material' }, 'b')).toContain('material');
    expect(describeResult({ kind: 'draw', reason: 'other' }, 'b')).toBe('Draw');
  });

  it('labels Elo bands in increasing order', () => {
    expect([1320, 1600, 2000, 2400, 3000].map(eloLabel)).toEqual(['Beginner', 'Club player', 'Strong club player', 'Master', 'Grandmaster']);
  });
});
