# 0001. Normalised-FEN directed graph, with unusable en passant squares stripped

## Context
Openings transpose: different move orders reach the same position, and a trainer should schedule and show that position once. A recursive move tree duplicates the subtree under every transposition and splits its progress across copies. PGN variations also repeat positions, and FEN's en passant field makes identical positions look different when no capture is possible.

## Options Considered
1. **Recursive move tree.** Natural to parse and render, but transpositions are copied and cards are per path.
2. **Graph keyed by the full FEN.** Merges transpositions, but the move counters differ, so equal positions get different keys.
3. **Graph keyed by the first four FEN fields, with en passant normalised.**

## Decision
Option 3. `toPositionKey` (`src/domain/fen.ts`) keeps board, turn, castling and en passant, and replaces the en passant square with `-` unless a legal en passant capture exists (checked with chess.js, which owns legality). `Repertoire.movesByFen` (`src/domain/repertoire.ts`) maps a key to its outgoing moves; `addMove` de-duplicates by UCI, so merged lines and repeated variations collapse. Progress cards use the same key.

`buildOutline` (`src/domain/outline.ts`) turns the graph back into a finite outline: a position is expanded once, later arrivals are marked `repeated`, and every arrival gets a `transposition` note with the other move order.

## Consequences
- Transpositions share one card and one status; the UI can show "also via ..." badges.
- Cycles are legal in the data, so any traversal must track visited keys (the outline and the drill do).
- Keys have no move numbers, so two lines that reach the same position at different move counts are the same node by design.
- chess.js is imported by `fen.ts`; it is the only package `domain/` may use.
