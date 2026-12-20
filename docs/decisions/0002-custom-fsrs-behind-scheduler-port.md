# 0002. Custom FSRS-5 behind the `IScheduler` port

## Context
The first version used SM-2. FSRS models recall as a forgetting curve with per-card stability and difficulty, and schedules to a target retention, which suits a large set of position cards better than a fixed ease factor. Saved progress from SM-2 users must survive.

## Options Considered
1. **Keep SM-2.** Simple, but weaker scheduling.
2. **Depend on `ts-fsrs`.** Maintained and complete, but a new dependency, and the app only needs the scheduling core for three grades.
3. **Write FSRS-5 ourselves behind a port.**

## Decision
Option 3. `IScheduler` (`src/domain/scheduler.ts`) is the only scheduling API the domain, hooks and UI know: `newCard`, `review`, `isDue`, `masteryOf`, `retrievability`. `src/domain/fsrs.ts` (about 130 lines) implements FSRS-5 with the published default weights, a 0.9 target retention and "mastered" at stability of 21 days or more; again/hard/good map to ratings 1/2/3. A lapse is due immediately, a same-day repeat uses the short-term stability formula, and there is no fuzz. `fsrsScheduler` is selected in one place, `src/App.tsx`. `src/domain/scheduler.contract.ts` is a reusable contract suite any scheduler must pass.

Storage moved to version 2. `decodeState` (`src/domain/serialize.ts`) converts version 1 SM-2 cards on load (interval to stability, ease to difficulty; never-reviewed cards come back as new).

## Consequences
- No new dependency, and the algorithm is unit-tested against hand-computed values (`fsrs.test.ts`).
- The default weights are not personalised; an optimiser would live behind the same port.
- Swapping the algorithm is a one-line change in `App.tsx`, plus a migration if the card shape changes.
- The SM-2 migration is a best-effort estimate, not an exact translation.
