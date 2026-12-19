import { useEffect, useState } from 'react';
import type { StoredState } from '../domain/serialize';
import { browserStore } from '../storage/browserStore';
import { loadState, saveState } from '../storage/stateStorage';

const store = browserStore();

/** Persisted app state. Reading and writing, and what to do when storage is unavailable, live in `src/storage/`. */
export function useStore() {
  const [state, setState] = useState<StoredState>(() => loadState(store));
  useEffect(() => {
    saveState(store, state);
  }, [state]);
  return [state, setState] as const;
}
