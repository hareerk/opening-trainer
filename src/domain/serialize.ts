import type { MistakeDeck, MistakeItem } from './mistakes';
import { DAY_MS } from './scheduler';
import type { AttemptRecord, CardMap, CardProgress, PgnSource, Result, Side } from './types';

export const STORE_VERSION = 2;
export const MAX_ATTEMPTS = 500;

export interface StoredState {
  customRepertoires: PgnSource[];
  cards: CardMap;
  attempts: AttemptRecord[];
  selectedId: string | null;
  /** Positions you got wrong while sparring, and their review schedule (kept apart from repertoire cards). */
  mistakes: MistakeDeck;
  mistakeCards: CardMap;
}

export const EMPTY_STATE: StoredState = {
  customRepertoires: [],
  cards: {},
  attempts: [],
  selectedId: null,
  mistakes: {},
  mistakeCards: {},
};

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isStr = (v: unknown): v is string => typeof v === 'string';
const isSide = (v: unknown): v is Side => v === 'w' || v === 'b';

function toCard(v: unknown): CardProgress | null {
  if (!isObj(v)) return null;
  const { positionKey, stability, difficulty, reps, lapses, lastReviewAt, dueAt } = v;
  if (!isStr(positionKey) || !isNum(stability) || !isNum(difficulty) || !isNum(reps)) return null;
  if (!isNum(lapses) || !isNum(lastReviewAt) || !isNum(dueAt)) return null;
  return { positionKey, stability, difficulty, reps, lapses, lastReviewAt, dueAt };
}

const clamp = (x: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, x));

/**
 * Version 1 stored SM-2 cards (interval, ease, repetitions). Carry them over to FSRS state:
 * the interval is the best estimate of stability, and ease (1.3 hard .. 2.5 default) maps onto difficulty (~9 .. 5).
 * Never-reviewed cards are dropped so they come back as new.
 */
function toCardFromSm2(v: unknown): CardProgress | null {
  if (!isObj(v)) return null;
  const { positionKey, intervalDays, easeFactor, repetitions, dueAt, lapses } = v;
  if (!isStr(positionKey) || !isNum(intervalDays) || !isNum(easeFactor)) return null;
  if (!isNum(repetitions) || !isNum(dueAt) || !isNum(lapses)) return null;
  if (repetitions === 0 && lapses === 0) return null;
  return {
    positionKey,
    stability: Math.max(0.5, intervalDays),
    difficulty: clamp(5 + (2.5 - easeFactor) * (4 / 1.2), 1, 10),
    reps: Math.max(1, repetitions),
    lapses,
    lastReviewAt: dueAt - intervalDays * DAY_MS,
    dueAt,
  };
}

const CLASSES = ['inaccuracy', 'mistake', 'blunder'] as const;

function toMistake(v: unknown): MistakeItem | null {
  if (!isObj(v)) return null;
  const { key, side, bestUci, bestSan, playedSan, lossCp, cls, addedAt } = v;
  if (!isStr(key) || !isSide(side) || !isStr(bestUci) || !isStr(bestSan) || !isStr(playedSan)) return null;
  if (!isNum(lossCp) || !isNum(addedAt)) return null;
  if (!CLASSES.some((c) => c === cls)) return null;
  return { key, side, bestUci, bestSan, playedSan, lossCp, cls: cls as MistakeItem['cls'], addedAt };
}

function readCards(raw: unknown, read: (v: unknown) => CardProgress | null): CardMap {
  const cards: CardMap = {};
  if (!isObj(raw)) return cards;
  for (const [key, value] of Object.entries(raw)) {
    const card = read(value);
    if (card && card.positionKey === key) cards[key] = card;
  }
  return cards;
}

function toSource(v: unknown): PgnSource | null {
  if (!isObj(v) || !isStr(v.id) || !isStr(v.name) || !isSide(v.side) || !isStr(v.pgn)) return null;
  return { id: v.id, name: v.name, side: v.side, pgn: v.pgn };
}

function toAttempt(v: unknown): AttemptRecord | null {
  if (!isObj(v) || !isNum(v.at) || !isStr(v.positionKey) || typeof v.firstTry !== 'boolean') return null;
  return { at: v.at, positionKey: v.positionKey, firstTry: v.firstTry };
}

function readMistakes(raw: unknown): MistakeDeck {
  const deck: MistakeDeck = {};
  if (!isObj(raw)) return deck;
  for (const [key, value] of Object.entries(raw)) {
    const item = toMistake(value);
    if (item && item.key === key) deck[key] = item;
  }
  return deck;
}

export function encodeState(state: StoredState): string {
  return JSON.stringify({
    version: STORE_VERSION,
    customRepertoires: state.customRepertoires,
    cards: state.cards,
    attempts: state.attempts.slice(-MAX_ATTEMPTS),
    selectedId: state.selectedId,
    mistakes: state.mistakes,
    mistakeCards: state.mistakeCards,
  });
}

/** Validate stored JSON. Bad individual records are dropped; a wrong version or malformed root is an error. */
export function decodeState(json: string): Result<StoredState, string> {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return { ok: false, error: 'Saved data is not valid JSON.' };
  }
  if (!isObj(raw)) return { ok: false, error: 'Saved data has the wrong shape.' };
  const version = raw.version;
  if (version !== STORE_VERSION && version !== 1) return { ok: false, error: `Unsupported saved-data version: ${String(raw.version)}.` };

  const cards = readCards(raw.cards, version === 1 ? toCardFromSm2 : toCard);
  const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
  return {
    ok: true,
    value: {
      customRepertoires: list(raw.customRepertoires).map(toSource).filter((s): s is PgnSource => s !== null),
      cards,
      attempts: list(raw.attempts).map(toAttempt).filter((a): a is AttemptRecord => a !== null).slice(-MAX_ATTEMPTS),
      selectedId: isStr(raw.selectedId) ? raw.selectedId : null,
      mistakes: readMistakes(raw.mistakes),
      mistakeCards: readCards(raw.mistakeCards, toCard),
    },
  };
}
