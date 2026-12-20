# 0005. Local-first storage behind `KeyValueStore`, and an architecture fitness test

## Context
The app has no backend, so all progress lives in the browser. `localStorage` can be blocked, full or hold old, hand-edited or corrupt data. Persistence had also drifted into a React hook, and the "domain has no browser code" rule was only a convention.

## Options Considered
1. **Call `localStorage` from the hook.** Least code, but untestable and mixes concerns.
2. **IndexedDB now.** Scales better, but is async and heavier than this data needs.
3. **A small synchronous port with a guarded browser adapter, plus an automated boundary test.**

## Decision
Option 3. `loadState` and `saveState` (`src/storage/stateStorage.ts`) work against `KeyValueStore` (`getItem`, `setItem`). They never throw: a missing, blocked, corrupt or unsupported store loads as `EMPTY_STATE`, and `saveState` returns `false` on failure. `src/storage/browserStore.ts` is the only file that touches `window.localStorage`; `useStore` is just React state around the two functions. The key stays `opening-trainer:v1`; the format version is inside the JSON.

`encodeState`/`decodeState` (`src/domain/serialize.ts`) write `STORE_VERSION = 2`, cap attempts at `MAX_ATTEMPTS`, and validate record by record: a bad card, attempt, source or mistake is dropped without losing the rest; a wrong version or a non-object root is rejected.

`src/architecture.test.ts` reads every source file and fails the Vitest run if `domain/` imports React or an upper layer, uses browser globals, or pulls an unlisted package, or if `engine/` or `storage/` import React, components or hooks.

## Consequences
- Persistence is unit-tested with an in-memory store, and the boundaries cannot erode quietly.
- Private-mode users keep working in memory but lose progress on reload.
- The test is a regex scan, not a parser, so unusual import forms could slip through.
- Moving to IndexedDB later means replacing the adapter and making the port async.
