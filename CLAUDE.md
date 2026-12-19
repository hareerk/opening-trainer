# CLAUDE.md

## Architecture Rules
- Strict separation between pure domain logic (`src/domain/`) and React UI (`src/components/`, `src/hooks/`).
- `src/domain/` MUST have zero React or browser (`window`/`localStorage`) imports so all logic runs deterministically in Vitest.
- Repertoires are a directed graph (`movesByFen`: normalized FEN -> outgoing moves), never a recursive tree. PGN variations are flattened into edges while parsing.
- Persistence goes through `src/storage/` (`loadState`/`saveState` over a `KeyValueStore`); `localStorage` is touched only in `src/storage/browserStore.ts`. `src/architecture.test.ts` enforces these layer boundaries (domain: no React, browser globals or upward imports) on every test run.
- Spaced repetition goes through the `IScheduler` port (`src/domain/scheduler.ts`); the algorithm (FSRS in `fsrs.ts`) is chosen in one place, `App.tsx`.
- Key all repertoire lookups and progress records by normalized FEN (first 4 FEN fields only) so transpositions resolve cleanly.

- Chess engines sit behind the `ChessEngine` port (`src/domain/engine.ts`): `init()`, `getBestMove(fen, { elo?, movetimeMs, signal? })`, `dispose()`. Sparring/review logic is tested with `FakeChessEngine`, never a real worker. The Stockfish adapter (`src/engine/`, UCI over a Web Worker, `stockfish-19-lite-single`) is lazy-loaded: nothing is fetched until the Sparring tab opens.

## Library Constraints
- Use `react-chessboard` v5 API: pass settings via a single `options={{ position, boardOrientation, onPieceDrop, squareStyles, arrows }}` prop.
- `onPieceDrop` signature is `({ piece, sourceSquare, targetSquare }) => boolean`. Always guard against `targetSquare === null`.
- `chess.js` owns move validation; never hand-roll chess legality checks.

## Verification Loop (Required Before Finishing Any Slice)
Run and confirm all pass before declaring a task complete:
1. `npm run typecheck` (`tsc --noEmit`)
2. `npm test -- --run` (Vitest)
3. `npm run build`

## Engineering Style
- Prefer small, single-responsibility functions and explicit TypeScript types (no `any`).
- Write unit tests first or alongside every `src/domain/` module, explicitly testing edge cases (nested PGN variations, comments, promotions, transpositions, invalid PGN input).
- Do not install extra dependencies without asking first.
