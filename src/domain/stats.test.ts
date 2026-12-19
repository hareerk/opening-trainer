import { describe, expect, it } from 'vitest';
import { START_KEY } from './fen';
import { parsePgn } from './pgn';
import { userPositions } from './repertoire';
import { fsrsScheduler as scheduler } from './fsrs';
import { DAY_MS } from './scheduler';
import { computeStats } from './stats';
import type { AttemptRecord, CardMap } from './types';

const NOW = new Date(2026, 0, 10, 9).getTime();
const parsed = parsePgn('1. e4 e5 2. Nf3 Nc6 3. Bb5', 'w', 'T');
if (!parsed.ok) throw new Error('fixture');
const rep = parsed.value;
const [k1, k2, k3] = userPositions(rep);

const reviewed = (key: string) => scheduler.review(scheduler.newCard(key, NOW), 'good', NOW);

const attempt = (positionKey: string, firstTry: boolean, at = NOW): AttemptRecord => ({ at, positionKey, firstTry });

describe('computeStats', () => {
  it('counts everything as new and due with no progress', () => {
    const s = computeStats(rep, {}, [], NOW, scheduler);
    expect(s).toMatchObject({ totalPositions: 3, dueToday: 3, accuracy: null, currentStreak: 0, bestStreak: 0 });
    expect(s.mastery).toEqual({ new: 3, learning: 0, mastered: 0 });
  });

  it('splits mastery and excludes future cards from due today', () => {
    const cards: CardMap = {
      [k1]: { ...reviewed(k1), stability: 30, dueAt: NOW + 30 * DAY_MS },
      [k2]: { ...reviewed(k2), dueAt: NOW + 2 * DAY_MS },
    };
    const s = computeStats(rep, cards, [], NOW, scheduler);
    expect(s.mastery).toEqual({ new: 1, learning: 1, mastered: 1 });
    expect(s.dueToday).toBe(1);
    expect(k3).toBeDefined();
  });

  it('counts a card due later today as due today', () => {
    const cards: CardMap = { [k1]: { ...reviewed(k1), dueAt: NOW + 60_000 } };
    expect(computeStats(rep, cards, [], NOW, scheduler).dueToday).toBe(3);
  });

  it('computes accuracy and streaks over first-try results', () => {
    const attempts = [attempt(k1, true), attempt(k2, true), attempt(k3, false), attempt(k1, true), attempt(k2, true), attempt(k3, true)];
    const s = computeStats(rep, {}, attempts, NOW, scheduler);
    expect(s.accuracy).toBeCloseTo(5 / 6);
    expect(s.bestStreak).toBe(3);
    expect(s.currentStreak).toBe(3);
  });

  it('ignores attempts from other repertoires', () => {
    expect(computeStats(rep, {}, [attempt(START_KEY.replace('w', 'b'), true)], NOW, scheduler).accuracy).toBeNull();
  });
});
