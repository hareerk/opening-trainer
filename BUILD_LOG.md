# Build Log & Retrospective

## Key Decisions Where I Steered Claude Code

- **Custom FSRS-5 vs. installing `ts-fsrs`:** When implementing spaced repetition, Claude asked whether to install `ts-fsrs` or write FSRS-5 directly, noting that adding a package would make the domain layer depend on it. I chose the ~130-line pure TypeScript implementation in `src/domain/fsrs.ts` to keep `src/domain/` dependency-free and avoid external API churn—while keeping it behind the `IScheduler` port (`src/domain/scheduler.ts`) and contract suite (`src/domain/scheduler.contract.ts`) so a third-party scheduler could still be dropped into an adapter later without touching the domain.
- **Extracting a dedicated storage layer:** Mid-build, `src/engine/` was cleanly isolated behind `ChessEngine` with fakes, whereas `localStorage` was still called directly inside `src/hooks/useStore.ts`. I directed Claude to extract `src/storage/` (`KeyValueStore`, `stateStorage.ts`, `browserStore.ts`) so storage failure modes (blocked private mode, quota errors, corrupt JSON, v1 SM-2 migration) could be unit-tested with an in-memory fake just like the engine.
- **Upgrading boundary checks into an architectural fitness function:** Rather than only checking for banned browser globals in `src/domain/`, I had Claude expand `src/architecture.test.ts` to enforce full layering rules across `domain/`, `engine/`, and `storage/` using Vite's `import.meta.glob` (no extra Node dependencies), including a meta-test proving the assertions actually fail on forbidden imports and globals.

## Pre-Submission Code Review Catches

Before finalising the repo, I audited the full generated codebase and fixed five real issues in a dedicated hardening commit (alongside adding a header Demo Clock wired through an injected clock function so FSRS intervals can be demonstrated live):

1. **Silent idle worker crash (`src/engine/uciEngine.ts`):** `transport.onError` only notified `this.rejectActive`. If the Stockfish WASM worker died while idle between turns (`rejectActive === null`), `this.transport` and `this.initPromise` stayed pointed at the dead worker until the next `isready` timed out. Updated `onError` to terminate and reset the transport/init state and added a regression test in `uciEngine.test.ts`.
2. **Stale cross-repertoire sparring path (`src/App.tsx`):** Navigating from Explore's *"Spar from here"* stored `sparPath`, which was not cleared when switching repertoires or opening the Sparring tab directly—causing moves from one opening to pre-load inside another. Cleared `sparPath` on repertoire change and direct tab navigation.
3. **Dead-end copy when 0 cards are due (`src/components/DrillView.tsx`):** The idle panel promised *"You can still run a round to review"* when `dueCount === 0`, but `nextStep` immediately ended the round. Aligned the copy and disabled the button when nothing is due.
4. **Lingering click-to-move selection (`src/components/Board.tsx`):** `selected` square state was not reset when `position` changed externally (opponent auto-replies, Explore navigation, or round resets), leaving a stale highlight behind.
5. **Generated metadata & dead CSS (`index.html`, `src/styles.css`):** Caught and replaced a stray `<meta name="claude:search">` tag left by the agent with a standard `<meta name="description">`, and removed a duplicate `.notes` CSS block.

## Friction & Process Lessons

- **Initializing Git too late:** I built the initial working implementation locally with Claude Code before running `git init`, which meant the first commit is a full baseline rather than individual feature slices—and required resolving a non-fast-forward push against GitHub's auto-generated `README.md` and splitting unstaged review fixes from docs manually. Next time, I would initialize Git on minute one and commit after every verified vertical slice to keep instant rollback checkpoints when steering an agent.
- **Keeping `src/domain/` clean from subtle leaks:** During the architecture audit, comment text mentioning `"Web Worker"` triggered naive global scanning, which forced `src/architecture.test.ts` to strip comments and string literals before checking identifiers so the guardrail stays reliable rather than noisy.

## What I Would Change Next

1. **Extract `hooks/useDrill.ts` into a pure session class:** `SparringSession` (`src/domain/sparring.ts`) proved much cleaner to test and reason about than `useDrill.ts`, which still mixes React timers, `useRef` mutation, and a manual `rerender` reducer. Pulling drill state transitions into `src/domain/` would unify both modes.
2. **Add a pawn promotion picker UI:** `domain/moves.ts` and `SparringSession.userMove` already support under-promotions (`q | r | b | n`) with unit tests, but `useSparring.ts` and `MistakeDrillView.tsx` currently default to `'q'` for MVP simplicity.
3. **Align "due now" vs. "due today":** `domain/stats.ts` evaluates due cards against `endOfLocalDay(now)` while `domain/drill.ts` checks strict `now`, which can show 1 due on the Progress Dashboard and 0 in Drill. Unifying the threshold or clarifying the label would remove that mismatch.
4. **Evolution to multi-user production:** Replace `browserStore` with an async IndexedDB adapter plus background sync pushing immutable `AttemptRecord` and review events to a backend API, keep Stockfish WASM client-side in the Web Worker, and add a Redis-cached BFF proxy if integrating an authenticated Lichess Opening Explorer later.
