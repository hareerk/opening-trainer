import { userPositions } from './repertoire';
import { endOfLocalDay } from './scheduler';
import type { IScheduler } from './scheduler';
import type { AttemptRecord, CardMap, Mastery, Repertoire } from './types';

export interface DrillStats {
  totalPositions: number;
  dueToday: number;
  mastery: Record<Mastery, number>;
  /** First-try-correct share of recorded attempts for this repertoire, 0..1, or null with no attempts. */
  accuracy: number | null;
  currentStreak: number;
  bestStreak: number;
}

export function computeStats(
  rep: Repertoire,
  cards: CardMap,
  attempts: readonly AttemptRecord[],
  now: number,
  scheduler: IScheduler,
): DrillStats {
  const keys = userPositions(rep);
  const mastery: Record<Mastery, number> = { new: 0, learning: 0, mastered: 0 };
  let dueToday = 0;
  const endOfToday = endOfLocalDay(now);
  for (const key of keys) {
    mastery[scheduler.masteryOf(cards[key])]++;
    if (scheduler.isDue(cards[key], endOfToday)) dueToday++;
  }

  const own = new Set(keys);
  const mine = attempts.filter((a) => own.has(a.positionKey));
  let current = 0;
  let best = 0;
  for (const a of mine) {
    current = a.firstTry ? current + 1 : 0;
    best = Math.max(best, current);
  }
  const correct = mine.filter((a) => a.firstTry).length;
  return {
    totalPositions: keys.length,
    dueToday,
    mastery,
    accuracy: mine.length === 0 ? null : correct / mine.length,
    currentStreak: current,
    bestStreak: best,
  };
}
