# Opening Trainer

A local-first Chess Opening Repertoire Trainer: FSRS-5 spaced repetition over your repertoire, PGN import with variations and transpositions, and a built-in drill, explore and progress view. It also spars you against Stockfish 19 (WASM, in a Web Worker) and turns your post-game mistakes into a drillable deck. No backend, no accounts; state lives in `localStorage`.

## Quick start

```powershell
npm install
npm run dev            # Vite dev server
npm test -- --run      # Vitest, includes src/architecture.test.ts
npm run typecheck      # tsc --noEmit
npm run build          # production bundle in dist/
```

## Architecture

```
  src/App.tsx   composition root: picks the adapters, owns app state
        |
        v
  components/  ->  hooks/  ->  domain/   <-  engine/   (UciEngine, Worker + WASM)
  (React UI)       (React      (pure TS,      storage/  (loadState / saveState)
                    glue)       no React,
                                no browser)
```

Dependencies point inward: `domain/` imports nothing from the other layers, and `engine/` and `storage/` implement ports that `domain/` declares or consumes. `src/architecture.test.ts` fails the test run if `domain/` touches React, browser globals or an upper layer, or if `engine/` or `storage/` import React, components or hooks.

| Port | Defined in | Adapter / implementations |
|---|---|---|
| `IScheduler` | `src/domain/scheduler.ts` | `fsrsScheduler` (`src/domain/fsrs.ts`), chosen in `App.tsx` |
| `ChessEngine` | `src/domain/engine.ts` | `UciEngine` via `createLazyEngine` (`src/engine/`); `FakeChessEngine` in tests |
| `KeyValueStore` | `src/storage/stateStorage.ts` | `browserStore()` (`localStorage`); in-memory fake in tests |

Repertoires are a directed graph keyed by normalised FEN (`movesByFen`), not a tree.

## Docs

| Document | What it covers |
|---|---|
| [CLAUDE.md](CLAUDE.md) | Architecture rules, library constraints and the verification loop |
| [ADR 0001](docs/decisions/0001-fen-graph-and-en-passant-normalisation.md) | FEN graph and en passant normalisation |
| [ADR 0002](docs/decisions/0002-custom-fsrs-behind-scheduler-port.md) | Custom FSRS-5 behind `IScheduler` |
| [ADR 0003](docs/decisions/0003-lazy-stockfish-wasm-and-uci-queue.md) | Lazy Stockfish WASM and the UCI queue |
| [ADR 0004](docs/decisions/0004-sparring-elo-bounds-and-review-scoring.md) | Elo bounds, eval pass and review scoring |
| [ADR 0005](docs/decisions/0005-local-first-storage-and-architecture-fitness-test.md) | Local-first storage and the architecture test |

## Scaling to Production

- **Storage:** move from `localStorage` to IndexedDB with an append-only review log, so devices can sync by merging logs. The `KeyValueStore` and `IScheduler` ports are the seams.
- **Engine:** Stockfish WASM stays client-side; the single-threaded build needs no special headers and no server compute.
- **Opening data:** if the Lichess Explorer is added, put a backend-for-frontend with a Redis cache in front of it. The app has no network calls today.
- **Drill and promotion:** add a promotion-piece picker, and refactor the drill flow (`src/hooks/useDrill.ts`) into a pure finite-state machine in `domain/`, like `SparringSession`.
