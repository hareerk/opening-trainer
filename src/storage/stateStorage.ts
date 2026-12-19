import { decodeState, EMPTY_STATE, encodeState } from '../domain/serialize';
import type { StoredState } from '../domain/serialize';

/** The slice of the Web Storage API we use, so tests can swap in memory and the domain never sees `localStorage`. */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** The key every version has used; the format version is inside the JSON. */
export const STORAGE_KEY = 'opening-trainer:v1';

/** Saved state, or an empty one if nothing is saved, storage is blocked, or the data cannot be read. */
export function loadState(store: KeyValueStore | null): StoredState {
  if (!store) return EMPTY_STATE;
  try {
    const raw = store.getItem(STORAGE_KEY);
    if (!raw) return EMPTY_STATE;
    const decoded = decodeState(raw);
    return decoded.ok ? decoded.value : EMPTY_STATE;
  } catch {
    return EMPTY_STATE;
  }
}

/** Save the state. False when storage is missing, blocked or full; the app then keeps working in memory. */
export function saveState(store: KeyValueStore | null, state: StoredState): boolean {
  if (!store) return false;
  try {
    store.setItem(STORAGE_KEY, encodeState(state));
    return true;
  } catch {
    return false;
  }
}
