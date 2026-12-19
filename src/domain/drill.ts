import { sideToMove } from './fen';
import { movesAt, userPositions } from './repertoire';
import type { IScheduler } from './scheduler';
import type { CardMap, Grade, PositionKey, Repertoire, RepertoireNode } from './types';

export function dueKeys(rep: Repertoire, cards: CardMap, now: number, scheduler: IScheduler): PositionKey[] {
  return userPositions(rep).filter((key) => scheduler.isDue(cards[key], now));
}

/** Every position reachable from `from` (inclusive). Cycle-safe, because transpositions can loop. */
export function reachableFrom(rep: Repertoire, from: PositionKey): Set<PositionKey> {
  const seen = new Set<PositionKey>([from]);
  const stack: PositionKey[] = [from];
  while (stack.length > 0) {
    const key = stack.pop()!;
    for (const n of movesAt(rep, key)) {
      if (!seen.has(n.nextFen)) {
        seen.add(n.nextFen);
        stack.push(n.nextFen);
      }
    }
  }
  return seen;
}

/** How many due user positions lie at or below `from`. */
export function dueBelow(
  rep: Repertoire,
  from: PositionKey,
  cards: CardMap,
  now: number,
  scheduler: IScheduler,
): number {
  const due = new Set(dueKeys(rep, cards, now, scheduler));
  let count = 0;
  for (const key of reachableFrom(rep, from)) if (due.has(key)) count++;
  return count;
}

/** The move leading to the most due positions; ties go to the alphabetically first SAN, so sessions are repeatable. */
export function chooseBranch(
  rep: Repertoire,
  nodes: readonly RepertoireNode[],
  cards: CardMap,
  now: number,
  scheduler: IScheduler,
): RepertoireNode | null {
  let best: RepertoireNode | null = null;
  let bestScore = 0;
  for (const n of [...nodes].sort((a, b) => a.san.localeCompare(b.san))) {
    const score = dueBelow(rep, n.nextFen, cards, now, scheduler);
    if (score > bestScore) {
      best = n;
      bestScore = score;
    }
  }
  return best;
}

export type DrillStep =
  | { kind: 'opponent'; move: RepertoireNode }
  | { kind: 'user-due'; moves: readonly RepertoireNode[] }
  | { kind: 'user-auto'; move: RepertoireNode }
  | { kind: 'end' };

/**
 * One step of a line walk from the start position.
 *  - Opponent to move: play the reply that leads to the most due positions.
 *  - User to move on a due position: ask the user.
 *  - User to move on a position that is not due: play the repertoire move toward due positions, for context.
 *  - Nothing due further down, a leaf, or a position already visited this round: the round ends.
 * `visited` guards against loops caused by repeated positions.
 */
export function nextStep(
  rep: Repertoire,
  key: PositionKey,
  cards: CardMap,
  now: number,
  scheduler: IScheduler,
  visited: ReadonlySet<PositionKey> = new Set(),
): DrillStep {
  const moves = movesAt(rep, key);
  if (moves.length === 0 || visited.has(key)) return { kind: 'end' };

  if (sideToMove(key) !== rep.side) {
    const move = chooseBranch(rep, moves, cards, now, scheduler);
    return move ? { kind: 'opponent', move } : { kind: 'end' };
  }
  if (scheduler.isDue(cards[key], now)) return { kind: 'user-due', moves };
  const move = chooseBranch(rep, moves, cards, now, scheduler);
  return move ? { kind: 'user-auto', move } : { kind: 'end' };
}

export interface AttemptSummary {
  wrongTries: number;
  usedHint: boolean;
  revealed: boolean;
}

/**
 * Any wrong move or a reveal is a lapse (interval reset). A hint alone is "hard". A clean first try is "good".
 */
export function gradeAttempt({ wrongTries, usedHint, revealed }: AttemptSummary): Grade {
  if (revealed || wrongTries > 0) return 'again';
  return usedHint ? 'hard' : 'good';
}
