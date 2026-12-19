import type { CardProgress, Grade, Mastery, PositionKey } from './types';

export const DAY_MS = 86_400_000;

/**
 * Port for a spaced-repetition algorithm. The rest of the domain (drill planning, stats) only
 * knows this interface, so FSRS can be swapped for another scheduler in one place (`App.tsx`).
 */
export interface IScheduler {
  readonly id: string;
  /** A card that has never been reviewed. It is due immediately. */
  newCard(key: PositionKey, now: number): CardProgress;
  /** The card after one review. Pure: never mutates `card`. */
  review(card: CardProgress, grade: Grade, now: number): CardProgress;
  /** A position with no card yet is new, and new cards are due. */
  isDue(card: CardProgress | undefined, now: number): boolean;
  masteryOf(card: CardProgress | undefined): Mastery;
  /** Probability (0..1) that the position is recalled at `now`. 0 for a card never reviewed. */
  retrievability(card: CardProgress, now: number): number;
}

/** Midnight at the end of the local day containing `now`. */
export function endOfLocalDay(now: number): number {
  const d = new Date(now);
  d.setHours(23, 59, 59, 999);
  return d.getTime();
}
