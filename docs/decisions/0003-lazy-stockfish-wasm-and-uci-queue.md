# 0003. Lazy single-threaded Stockfish WASM and a serialised UCI queue

## Context
Sparring needs a real engine in the browser, but most sessions never open it. The WASM is about 1.8 MB. Multi-threaded builds need `SharedArrayBuffer`, which requires COOP/COEP headers that static hosts often cannot set. UCI is a line protocol with no request IDs, so overlapping commands corrupt each other.

## Options Considered
1. **Multi-threaded Stockfish.** Faster, but needs cross-origin isolation headers.
2. **Load the engine at startup.** Simple, but costs every user the download.
3. **`stockfish-19-lite-single`, lazy-loaded behind a port, driven by a serialised command queue.**

## Decision
Option 3. App code sees only `ChessEngine` (`src/domain/engine.ts`: `init`, `getBestMove`, `dispose`). `createLazyEngine` (`src/engine/lazyEngine.ts`) imports `stockfishEngine.ts` on first use, and `SparringView` is `React.lazy`, so nothing engine-related loads until the Sparring tab opens. A failed load can be retried.

`UciEngine` (`src/engine/uciEngine.ts`) talks over a `UciTransport` and runs one search at a time: `uci`/`uciok`, then `isready`/`readyok`, then each search queued behind the last. Aborting sends `stop` and waits for the `bestmove` the engine still owes before the next command. It has an init timeout, a search watchdog, and recovers from a worker that dies (including while idle) by booting a fresh one. `dispose` sends `quit` and terminates the worker.

## Consequences
- No special headers on any host; the cost is lower engine speed.
- Tests use `FakeChessEngine` and `FakeUciTransport`; no real worker runs in Vitest.
- Stockfish.js is GPL-3.0, which matters if the app is distributed.
- A crash mid-search rejects that search; the caller retries.
