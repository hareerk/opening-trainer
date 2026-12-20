# 0004. Elo clamping, a separate full-strength eval pass, and winning-chance review scoring

## Context
Sparring offers a chosen Elo, an eval bar, and a post-game review. Stockfish's `UCI_Elo` has a range that depends on the build, and strength-limited searches report scores that are near zero and unreliable. Raw centipawn drops also misjudge positions: losing 200 cp from +10 is not like losing 200 cp from 0.

## Options Considered
1. **Hard-code the Elo range and show the limited search's score.** Simple, but the bar sits near 0.00 and a different build breaks the range.
2. **Read the advertised range; evaluate separately at full strength.**
3. **Classify review moves by centipawn loss alone.**
4. **Classify by the drop in winning chance.**

## Decision
Options 2 and 4. `UciEngine` parses `option name UCI_Elo ... min .. max ..` from the handshake and clamps each request into it; the default is 1320-3190 until the engine says otherwise. A request without `elo` sets `UCI_LimitStrength` false.

`SparringSession` (`src/domain/sparring.ts`) plays the engine's limited-strength reply but does not display its score. While the user thinks, `updateEval` runs a full-strength search (`evalMovetimeMs`) and updates the bar; it is cancelled when the user moves and ignores failures.

`reviewGame` (`src/domain/review.ts`) converts scores with `winChance(cp) = 1 / (1 + exp(-0.00368208 * cp))` (Lichess's curve). A drop of 0.05, 0.10 or 0.15 is an inaccuracy, mistake or blunder (`LOSS_THRESHOLDS`). Mate scores map to a large finite cp (`MATE_CP`).

## Consequences
- The eval bar is meaningful at every Elo, at the price of an extra search per user move.
- Thresholds are tuned for readable output, not calibrated against a player population.
- Only mistakes and blunders enter the mistake deck, and only the engine's single best move counts as correct there, even if other moves are equally good.
