import { DAY_MS } from './scheduler';
import type { IScheduler } from './scheduler';
import type { CardProgress, Grade, Mastery } from './types';

/** FSRS-5. The 19 default weights are the published defaults; the forgetting curve is a power law. */
export interface FsrsParams {
  w: readonly number[];
  /** Target recall probability when a card comes due. */
  requestRetention: number;
  /** Stability (days) from which a position counts as mastered. */
  masteredStability: number;
}

export const DEFAULT_PARAMS: FsrsParams = {
  w: [
    0.40255, 1.18385, 3.173, 15.69105, 7.1949, 0.5345, 1.4604, 0.0046, 1.54575, 0.1192, 1.01925, 1.9395, 0.11, 0.29605,
    2.2698, 0.2315, 2.9898, 0.51655, 0.6621,
  ],
  requestRetention: 0.9,
  masteredStability: 21,
};

const DECAY = -0.5;
const FACTOR = 19 / 81;
const MIN_STABILITY = 0.01;
const MAX_STABILITY_DAYS = 36_500;

/** again/hard/good map onto FSRS ratings 1/2/3. */
const RATING: Record<Grade, 1 | 2 | 3> = { again: 1, hard: 2, good: 3 };

const clamp = (x: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, x));

function forgettingCurve(elapsedDays: number, stability: number): number {
  return Math.pow(1 + (FACTOR * elapsedDays) / stability, DECAY);
}

function intervalDays(stability: number, retention: number): number {
  return (stability / FACTOR) * (Math.pow(retention, 1 / DECAY) - 1);
}

function initialDifficulty(w: readonly number[], rating: number): number {
  return clamp(w[4] - Math.exp(w[5] * (rating - 1)) + 1, 1, 10);
}

function nextDifficulty(w: readonly number[], d: number, rating: number): number {
  const damped = d + (-w[6] * (rating - 3) * (10 - d)) / 9;
  return clamp(w[7] * initialDifficulty(w, 4) + (1 - w[7]) * damped, 1, 10);
}

function recallStability(w: readonly number[], d: number, s: number, r: number, rating: number): number {
  const hardPenalty = rating === 2 ? w[15] : 1;
  const gain = Math.exp(w[8]) * (11 - d) * Math.pow(s, -w[9]) * (Math.exp((1 - r) * w[10]) - 1) * hardPenalty;
  return s * (1 + gain);
}

function forgetStability(w: readonly number[], d: number, s: number, r: number): number {
  const next = w[11] * Math.pow(d, -w[12]) * (Math.pow(s + 1, w[13]) - 1) * Math.exp((1 - r) * w[14]);
  return Math.min(next, s);
}

function sameDayStability(w: readonly number[], s: number, rating: number): number {
  return s * Math.exp(w[17] * (rating - 3 + w[18]));
}

export function createFsrsScheduler(overrides: Partial<FsrsParams> = {}): IScheduler {
  const params: FsrsParams = { ...DEFAULT_PARAMS, ...overrides };
  const { w } = params;
  if (w.length < 19) throw new Error('FSRS needs 19 weights.');

  const newCard = (key: string, now: number): CardProgress => ({
    positionKey: key,
    stability: 0,
    difficulty: 0,
    reps: 0,
    lapses: 0,
    lastReviewAt: 0,
    dueAt: now,
  });

  const retrievability = (card: CardProgress, now: number): number => {
    if (card.reps === 0 || card.stability <= 0) return 0;
    const elapsed = Math.max(0, (now - card.lastReviewAt) / DAY_MS);
    return forgettingCurve(elapsed, card.stability);
  };

  const review = (card: CardProgress, grade: Grade, now: number): CardProgress => {
    const rating = RATING[grade];
    const lapses = card.lapses + (grade === 'again' ? 1 : 0);
    let stability: number;
    let difficulty: number;

    if (card.reps === 0) {
      stability = w[rating - 1];
      difficulty = initialDifficulty(w, rating);
    } else {
      const elapsed = Math.max(0, (now - card.lastReviewAt) / DAY_MS);
      const r = forgettingCurve(elapsed, card.stability);
      difficulty = nextDifficulty(w, card.difficulty, rating);
      if (elapsed < 1) stability = sameDayStability(w, card.stability, rating);
      else if (grade === 'again') stability = forgetStability(w, card.difficulty, card.stability, r);
      else stability = recallStability(w, card.difficulty, card.stability, r, rating);
    }
    stability = clamp(stability, MIN_STABILITY, MAX_STABILITY_DAYS);

    // A lapse is asked again straight away; otherwise wait the interval for the target retention (at least a day).
    const dueAt =
      grade === 'again'
        ? now
        : now + clamp(Math.round(intervalDays(stability, params.requestRetention)), 1, MAX_STABILITY_DAYS) * DAY_MS;

    return { ...card, stability, difficulty, reps: card.reps + 1, lapses, lastReviewAt: now, dueAt };
  };

  const masteryOf = (card: CardProgress | undefined): Mastery => {
    if (!card || card.reps === 0) return 'new';
    return card.stability >= params.masteredStability ? 'mastered' : 'learning';
  };

  return {
    id: 'fsrs-5',
    newCard,
    review,
    isDue: (card, now) => !card || card.dueAt <= now,
    masteryOf,
    retrievability,
  };
}

export const fsrsScheduler: IScheduler = createFsrsScheduler();
