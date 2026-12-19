import { describe, expect, it } from 'vitest';
import { chooseBranch, dueBelow, dueKeys, gradeAttempt, nextStep, reachableFrom } from './drill';
import { START_KEY } from './fen';
import { applySan } from './moves';
import { parsePgn } from './pgn';
import { movesAt, userPositions } from './repertoire';
import { fsrsScheduler as scheduler } from './fsrs';
import { DAY_MS } from './scheduler';
import type { CardMap, Repertoire } from './types';

const NOW = new Date(2026, 0, 10, 9).getTime();

function rep(pgn: string): Repertoire {
  const r = parsePgn(pgn, 'w', 'T');
  if (!r.ok) throw new Error(r.error.message);
  return r.value;
}

const play = (sans: string[]) => sans.reduce((k, s) => applySan(k, s)!.nextFen, START_KEY);
const later = (key: string): CardMap[string] => ({ ...scheduler.review(scheduler.newCard(key, NOW), 'good', NOW), dueAt: NOW + 3 * DAY_MS });

/** Everything not listed in `due` is scheduled in the future. */
function cardsExcept(r: Repertoire, due: string[]): CardMap {
  const cards: CardMap = {};
  for (const k of userPositions(r)) if (!due.includes(k)) cards[k] = later(k);
  return cards;
}

const R = rep('1. e4 e5 (1... c5 2. Nf3 d6) 2. Nf3 Nc6 3. Bb5');

describe('due positions', () => {
  it('treats every user position as due when there are no cards', () => {
    expect(dueKeys(R, {}, NOW, scheduler)).toHaveLength(userPositions(R).length);
  });

  it('finds the user positions below a branch', () => {
    expect(dueBelow(R, play(['e4', 'c5']), {}, NOW, scheduler)).toBe(1);
    expect(dueBelow(R, play(['e4', 'e5']), {}, NOW, scheduler)).toBe(2);
    expect(reachableFrom(R, START_KEY).size).toBeGreaterThan(5);
  });
});

describe('nextStep', () => {
  it('asks the user on a due start position', () => {
    const s = nextStep(R, START_KEY, {}, NOW, scheduler);
    expect(s.kind).toBe('user-due');
  });

  it('auto-plays the user\'s move on a position that is not due, toward a due one', () => {
    const target = play(['e4', 'e5', 'Nf3', 'Nc6']);
    const s = nextStep(R, START_KEY, cardsExcept(R, [target]), NOW, scheduler);
    expect(s).toMatchObject({ kind: 'user-auto', move: { san: 'e4' } });
  });

  it('chooses the opponent reply that leads to a due position', () => {
    const dueViaC5 = play(['e4', 'c5']);
    const s = nextStep(R, play(['e4']), cardsExcept(R, [dueViaC5]), NOW, scheduler);
    expect(s).toMatchObject({ kind: 'opponent', move: { san: 'c5' } });
    const dueViaE5 = play(['e4', 'e5']);
    expect(nextStep(R, play(['e4']), cardsExcept(R, [dueViaE5]), NOW, scheduler)).toMatchObject({ kind: 'opponent', move: { san: 'e5' } });
  });

  it('breaks ties between opponent replies by SAN, deterministically', () => {
    const even = rep('1. e4 e5 (1... c5 2. Nf3) 2. Nf3');
    expect(nextStep(even, play(['e4']), {}, NOW, scheduler)).toMatchObject({ kind: 'opponent', move: { san: 'c5' } });
  });

  it('prefers the opponent reply with more due positions below it', () => {
    expect(nextStep(R, play(['e4']), {}, NOW, scheduler)).toMatchObject({ kind: 'opponent', move: { san: 'e5' } });
  });

  it('ends when nothing is due', () => {
    expect(nextStep(R, START_KEY, cardsExcept(R, []), NOW, scheduler)).toEqual({ kind: 'end' });
  });

  it('ends at a leaf and on a revisited position', () => {
    const leaf = play(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5']);
    expect(nextStep(R, leaf, {}, NOW, scheduler)).toEqual({ kind: 'end' });
    expect(nextStep(R, START_KEY, {}, NOW, scheduler, new Set([START_KEY]))).toEqual({ kind: 'end' });
  });

  it('chooseBranch returns null when no branch has due positions', () => {
    expect(chooseBranch(R, movesAt(R, play(['e4'])), cardsExcept(R, []), NOW, scheduler)).toBeNull();
  });

  it('survives a repetition loop without hanging', () => {
    const loop = rep('1. Nf3 Nf6 2. Ng1 Ng8 3. Nf3 Nf6 4. d4');
    const visited = new Set<string>();
    let key = START_KEY;
    for (let i = 0; i < 20; i++) {
      const s = nextStep(loop, key, {}, NOW, scheduler, visited);
      if (s.kind === 'end') return;
      visited.add(key);
      const move = s.kind === 'user-due' ? s.moves[0] : s.move;
      key = move.nextFen;
    }
    throw new Error('did not terminate');
  });
});

describe('gradeAttempt', () => {
  it.each([
    [{ wrongTries: 0, usedHint: false, revealed: false }, 'good'],
    [{ wrongTries: 0, usedHint: true, revealed: false }, 'hard'],
    [{ wrongTries: 1, usedHint: false, revealed: false }, 'again'],
    [{ wrongTries: 1, usedHint: true, revealed: false }, 'again'],
    [{ wrongTries: 0, usedHint: false, revealed: true }, 'again'],
  ] as const)('%j -> %s', (attempt, grade) => {
    expect(gradeAttempt(attempt)).toBe(grade);
  });
});
