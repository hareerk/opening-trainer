import { describe, expect, it } from 'vitest';
import { DAY_MS } from './scheduler';
import type { IScheduler } from './scheduler';
import type { CardProgress } from './types';

const T0 = Date.UTC(2026, 0, 1, 12);

function finite(card: CardProgress): boolean {
  return [card.stability, card.difficulty, card.reps, card.lapses, card.lastReviewAt, card.dueAt].every(Number.isFinite);
}

/** Behaviour every scheduler must have, whatever its algorithm. Call it from a `*.test.ts` file. */
export function schedulerContract(name: string, make: () => IScheduler): void {
  describe(`${name} satisfies IScheduler`, () => {
    const s = make();

    it('starts new and due', () => {
      const c = s.newCard('k', T0);
      expect(s.masteryOf(c)).toBe('new');
      expect(s.isDue(c, T0)).toBe(true);
      expect(s.isDue(undefined, T0)).toBe(true);
      expect(s.masteryOf(undefined)).toBe('new');
      expect(c.positionKey).toBe('k');
    });

    it('does not mutate the card it reviews', () => {
      const c = s.newCard('k', T0);
      const snapshot = { ...c };
      s.review(c, 'good', T0);
      expect(c).toEqual(snapshot);
    });

    it('good pushes the due date into the future and leaves "new"', () => {
      const c = s.review(s.newCard('k', T0), 'good', T0);
      expect(c.dueAt).toBeGreaterThan(T0);
      expect(s.isDue(c, T0)).toBe(false);
      expect(s.masteryOf(c)).not.toBe('new');
    });

    it('again makes the card due now, counts a lapse and is never "new" afterwards', () => {
      let c = s.review(s.newCard('k', T0), 'good', T0);
      c = s.review(c, 'again', T0 + DAY_MS);
      expect(c.dueAt).toBe(T0 + DAY_MS);
      expect(c.lapses).toBe(1);
      expect(s.masteryOf(c)).toBe('learning');
    });

    it('is due exactly from dueAt onwards', () => {
      const c = s.review(s.newCard('k', T0), 'good', T0);
      expect(s.isDue(c, c.dueAt - 1)).toBe(false);
      expect(s.isDue(c, c.dueAt)).toBe(true);
      expect(s.isDue(c, c.dueAt + DAY_MS)).toBe(true);
    });

    it('grading well on schedule never schedules sooner than the previous interval', () => {
      let c = s.newCard('k', T0);
      let now = T0;
      let previous = 0;
      for (let i = 0; i < 8; i++) {
        c = s.review(c, 'good', now);
        const interval = c.dueAt - now;
        expect(interval).toBeGreaterThanOrEqual(previous);
        previous = interval;
        now = c.dueAt;
      }
    });

    it('stays finite under any mix of grades', () => {
      let c = s.newCard('k', T0);
      let now = T0;
      const grades = ['again', 'hard', 'good', 'good', 'again', 'again', 'hard', 'good', 'good', 'good'] as const;
      for (let i = 0; i < 60; i++) {
        c = s.review(c, grades[i % grades.length], now);
        expect(finite(c)).toBe(true);
        now = Math.max(now, c.dueAt) + (i % 3) * 3_600_000;
      }
    });

    it('reports a recall probability between 0 and 1 that falls over time', () => {
      const c = s.review(s.newCard('k', T0), 'good', T0);
      const soon = s.retrievability(c, T0 + 1000);
      const late = s.retrievability(c, T0 + 60 * DAY_MS);
      expect(soon).toBeLessThanOrEqual(1);
      expect(late).toBeGreaterThanOrEqual(0);
      expect(late).toBeLessThan(soon);
      expect(s.retrievability(s.newCard('k', T0), T0)).toBe(0);
    });
  });
}
