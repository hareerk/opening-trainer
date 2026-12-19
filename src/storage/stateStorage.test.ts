import { describe, expect, it } from 'vitest';
import { fsrsScheduler } from '../domain/fsrs';
import { EMPTY_STATE } from '../domain/serialize';
import type { StoredState } from '../domain/serialize';
import { loadState, saveState, STORAGE_KEY } from './stateStorage';
import type { KeyValueStore } from './stateStorage';

function memoryStore(initial: Record<string, string> = {}): KeyValueStore & { data: Record<string, string> } {
  const data = { ...initial };
  return {
    data,
    getItem: (k) => data[k] ?? null,
    setItem: (k, v) => {
      data[k] = v;
    },
  };
}

const throwing: KeyValueStore = {
  getItem: () => {
    throw new Error('blocked');
  },
  setItem: () => {
    throw new Error('quota exceeded');
  },
};

const state: StoredState = {
  customRepertoires: [{ id: 'c1', name: 'Mine', side: 'b', pgn: '1. e4 c5' }],
  cards: { k: fsrsScheduler.review(fsrsScheduler.newCard('k', 1000), 'good', 1000) },
  attempts: [{ at: 1, positionKey: 'k', firstTry: true }],
  selectedId: 'c1',
  mistakes: { m: { key: 'm', side: 'w', bestUci: 'e2e4', bestSan: 'e4', playedSan: 'a3', lossCp: 200, cls: 'mistake', addedAt: 5 } },
  mistakeCards: { m: fsrsScheduler.newCard('m', 5) },
};

describe('loadState', () => {
  it('starts empty when nothing is saved', () => {
    expect(loadState(memoryStore())).toEqual(EMPTY_STATE);
  });

  it('reads back what saveState wrote, including the mistake deck', () => {
    const store = memoryStore();
    expect(saveState(store, state)).toBe(true);
    expect(loadState(store)).toEqual(state);
  });

  it('writes under the key earlier versions used, so existing progress keeps loading', () => {
    const store = memoryStore();
    saveState(store, state);
    expect(Object.keys(store.data)).toEqual([STORAGE_KEY]);
    expect(STORAGE_KEY).toBe('opening-trainer:v1');
  });

  it('starts empty, without throwing, on corrupt or unsupported data', () => {
    expect(loadState(memoryStore({ [STORAGE_KEY]: '{oops' }))).toEqual(EMPTY_STATE);
    expect(loadState(memoryStore({ [STORAGE_KEY]: '[]' }))).toEqual(EMPTY_STATE);
    expect(loadState(memoryStore({ [STORAGE_KEY]: '{"version":99}' }))).toEqual(EMPTY_STATE);
    expect(loadState(memoryStore({ [STORAGE_KEY]: '' }))).toEqual(EMPTY_STATE);
  });

  it('migrates a version-1 (SM-2) save', () => {
    const v1 = JSON.stringify({
      version: 1,
      customRepertoires: [],
      attempts: [],
      selectedId: null,
      cards: { k: { positionKey: 'k', intervalDays: 6, easeFactor: 2.5, repetitions: 2, lapses: 0, dueAt: 5_000_000_000 } },
    });
    const loaded = loadState(memoryStore({ [STORAGE_KEY]: v1 }));
    expect(loaded.cards.k).toMatchObject({ reps: 2, stability: 6 });
    expect(loaded.mistakes).toEqual({});
  });

  it('starts empty when storage is blocked or absent', () => {
    expect(loadState(throwing)).toEqual(EMPTY_STATE);
    expect(loadState(null)).toEqual(EMPTY_STATE);
  });
});

describe('saveState', () => {
  it('reports failure instead of throwing when storage is full, blocked or absent', () => {
    expect(saveState(throwing, state)).toBe(false);
    expect(saveState(null, state)).toBe(false);
  });
});
