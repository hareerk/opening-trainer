import type { KeyValueStore } from './stateStorage';

/** The browser's localStorage, or null when it is unavailable (blocked, private mode). The only file that touches it. */
export function browserStore(): KeyValueStore | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}
