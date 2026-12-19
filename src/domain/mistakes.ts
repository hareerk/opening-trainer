import { fullFenFromKey, sideToMove, toPositionKey } from './fen';
import type { AnalysedMove, GameReview, MoveClass } from './review';
import type { IScheduler } from './scheduler';
import type { CardMap, PositionKey, Side } from './types';

/** A position where you went wrong in a sparring game, and what the engine wanted instead. */
export interface MistakeItem {
  key: PositionKey;
  side: Side;
  bestUci: string;
  bestSan: string;
  /** The move you played last time it went wrong. */
  playedSan: string;
  lossCp: number;
  cls: MoveClass;
  addedAt: number;
}

export type MistakeDeck = Record<PositionKey, MistakeItem>;

/** Classes worth drilling. Inaccuracies are shown in the review but do not clutter the deck. */
const DRILLABLE: readonly MoveClass[] = ['mistake', 'blunder'];

export function fenOf(item: MistakeItem): string {
  return fullFenFromKey(item.key);
}

/** The drillable mistakes in a review, as deck items. */
export function mistakesFromReview(review: GameReview, now: number): MistakeItem[] {
  const items: MistakeItem[] = [];
  for (const m of review.flagged) {
    const item = toItem(m, now);
    if (item) items.push(item);
  }
  return items;
}

function toItem(m: AnalysedMove, now: number): MistakeItem | null {
  if (!DRILLABLE.includes(m.cls) || !m.bestUci || !m.bestSan) return null;
  const key = toPositionKey(m.fenBefore);
  return {
    key,
    side: sideToMove(key),
    bestUci: m.bestUci,
    bestSan: m.bestSan,
    playedSan: m.san,
    lossCp: m.lossCp,
    cls: m.cls,
    addedAt: now,
  };
}

/**
 * Add items to the deck. A position already in the deck keeps its original `addedAt` but takes the newest
 * best move and mistake, so a later, deeper review corrects it.
 */
export function addToDeck(deck: MistakeDeck, items: readonly MistakeItem[]): MistakeDeck {
  const next: MistakeDeck = { ...deck };
  for (const item of items) {
    const old = next[item.key];
    next[item.key] = old ? { ...item, addedAt: old.addedAt } : item;
  }
  return next;
}

export function removeFromDeck(deck: MistakeDeck, key: PositionKey): MistakeDeck {
  const { [key]: _gone, ...rest } = deck;
  return rest;
}

/** Items due for review, the longest-waiting first (new items by when they were added). */
export function dueMistakes(
  deck: MistakeDeck,
  cards: CardMap,
  now: number,
  scheduler: IScheduler,
  only?: ReadonlySet<PositionKey>,
): MistakeItem[] {
  return Object.values(deck)
    .filter((item) => (!only || only.has(item.key)) && scheduler.isDue(cards[item.key], now))
    .sort((a, b) => (cards[a.key]?.dueAt ?? a.addedAt) - (cards[b.key]?.dueAt ?? b.addedAt) || a.key.localeCompare(b.key));
}

export function isBestMove(item: MistakeItem, uci: string): boolean {
  return item.bestUci === uci;
}
