This file is a merged representation of a subset of the codebase, containing files not matching ignore patterns, combined into a single document by Repomix.

# File Summary

## Purpose
This file contains a packed representation of a subset of the repository's contents that is considered the most important context.
It is designed to be easily consumable by AI systems for analysis, code review,
or other automated processes.

## File Format
The content is organized as follows:
1. This summary section
2. Repository information
3. Directory structure
4. Repository files (if enabled)
5. Multiple file entries, each consisting of:
  a. A header with the file path (## File: path/to/file)
  b. The full contents of the file in a code block

## Usage Guidelines
- This file should be treated as read-only. Any changes should be made to the
  original repository files, not this packed version.
- When processing this file, use the file path to distinguish
  between different files in the repository.
- Be aware that this file may contain sensitive information. Handle it with
  the same level of security as you would the original repository.

## Notes
- Some files may have been excluded based on .gitignore rules and Repomix's configuration
- Binary files are not included in this packed representation. Please refer to the Repository Structure section for a complete list of file paths, including binary files
- Files matching these patterns are excluded: package-lock.json, public/**/*.wasm, public/**/*.js
- Files matching patterns in .gitignore are excluded
- Files matching default ignore patterns are excluded
- Files are sorted by Git change count (files with more changes are at the bottom)
- Git logs (50 commits) are included to show development patterns

# Directory Structure
```
src/
  components/
    Board.tsx
    Dashboard.tsx
    DrillView.tsx
    ErrorBoundary.tsx
    EvalBar.tsx
    ExploreView.tsx
    MistakeDrillView.tsx
    MoveTreePanel.tsx
    RepertoirePicker.tsx
    SparringView.tsx
  domain/
    builtins.test.ts
    builtins.ts
    drill.test.ts
    drill.ts
    engine.test.ts
    engine.ts
    fakeEngine.ts
    fen.test.ts
    fen.ts
    fsrs.test.ts
    fsrs.ts
    mistakes.test.ts
    mistakes.ts
    moves.test.ts
    moves.ts
    outline.test.ts
    outline.ts
    pgn.test.ts
    pgn.ts
    repertoire.test.ts
    repertoire.ts
    repertoireIntegrity.test.ts
    repertoireIntegrity.ts
    review.test.ts
    review.ts
    scheduler.contract.ts
    scheduler.ts
    serialize.test.ts
    serialize.ts
    sparring.test.ts
    sparring.ts
    sparringText.test.ts
    sparringText.ts
    stats.test.ts
    stats.ts
    types.ts
  engine/
    fakeTransport.ts
    lazyEngine.test.ts
    lazyEngine.ts
    stockfishEngine.ts
    uciEngine.test.ts
    uciEngine.ts
  hooks/
    useDrill.ts
    useRepertoires.ts
    useSparring.ts
    useStore.ts
  storage/
    browserStore.ts
    stateStorage.test.ts
    stateStorage.ts
  App.tsx
  architecture.test.ts
  main.tsx
  styles.css
  vite-env.d.ts
CLAUDE.md
index.html
package.json
tsconfig.json
vite.config.ts
```

# Files

## File: src/components/Board.tsx
```typescript
import { useState } from 'react';
import type { CSSProperties } from 'react';
import { Chessboard } from 'react-chessboard';
import type { Arrow, ChessboardOptions } from 'react-chessboard';
import { fullFenFromKey } from '../domain/fen';
import type { PositionKey } from '../domain/types';

export interface BoardProps {
  position: PositionKey;
  orientation: 'white' | 'black';
  /** Called with a drop or a click-to-move. Return true if the move was accepted. Omit for a read-only board. */
  onMove?: (from: string, to: string) => boolean;
  squareStyles?: Record<string, CSSProperties>;
  arrows?: Arrow[];
}

const SELECTED: CSSProperties = { boxShadow: 'inset 0 0 0 4px rgba(242, 193, 78, 0.95)' };

export function Board({ position, orientation, onMove, squareStyles = {}, arrows = [] }: BoardProps) {
  const [selected, setSelected] = useState<string | null>(null);
  const styles = selected ? { ...squareStyles, [selected]: { ...squareStyles[selected], ...SELECTED } } : squareStyles;

  const options: ChessboardOptions = {
    id: 'trainer-board',
    position: fullFenFromKey(position),
    boardOrientation: orientation,
    allowDragging: onMove !== undefined,
    allowDrawingArrows: false,
    animationDurationInMs: 180,
    squareStyles: styles,
    arrows,
    lightSquareStyle: { backgroundColor: '#ecd9b5' },
    darkSquareStyle: { backgroundColor: '#a8764b' },
    onPieceDrop: ({ sourceSquare, targetSquare }) => {
      setSelected(null);
      if (!onMove || targetSquare === null) return false;
      return onMove(sourceSquare, targetSquare);
    },
    onSquareClick: ({ piece, square }) => {
      if (!onMove) return;
      if (selected === square) {
        setSelected(null);
        return;
      }
      if (selected) {
        const accepted = onMove(selected, square);
        if (accepted || !piece) {
          setSelected(null);
          return;
        }
      }
      setSelected(piece ? square : null);
    },
  };

  return (
    <div className="board">
      <Chessboard options={options} />
    </div>
  );
}
```

## File: src/components/Dashboard.tsx
```typescript
import { useState } from 'react';
import type { AttemptRecord, CardMap, Repertoire } from '../domain/types';
import type { IScheduler } from '../domain/scheduler';
import { computeStats } from '../domain/stats';

interface Props {
  rep: Repertoire;
  cards: CardMap;
  scheduler: IScheduler;
  attempts: readonly AttemptRecord[];
  onReset: () => void;
}


export function Dashboard({ rep, cards, scheduler, attempts, onReset }: Props) {
  const [armed, setArmed] = useState(false);
  const s = computeStats(rep, cards, attempts, Date.now(), scheduler);
  const pct = (n: number) => (s.totalPositions === 0 ? 0 : (n / s.totalPositions) * 100);
  const tiles: { label: string; value: string }[] = [
    { label: 'Positions', value: String(s.totalPositions) },
    { label: 'Due today', value: String(s.dueToday) },
    { label: 'Accuracy', value: s.accuracy === null ? '–' : `${Math.round(s.accuracy * 100)}%` },
    { label: 'Streak', value: `${s.currentStreak}` },
  ];
  const segments = [
    { key: 'mastered', label: 'Mastered', n: s.mastery.mastered },
    { key: 'learning', label: 'Learning', n: s.mastery.learning },
    { key: 'new', label: 'New', n: s.mastery.new },
  ] as const;

  return (
    <div className="stack-lg">
      <h2>{rep.name}</h2>
      <div className="tiles">
        {tiles.map((t) => (
          <div key={t.label} className="tile">
            <div className="tile-value">{t.value}</div>
            <div className="tile-label">{t.label}</div>
          </div>
        ))}
      </div>
      <p className="mute">Best streak: {s.bestStreak} correct on the first try in a row. Accuracy counts first-try answers only.</p>

      <section className="panel stack">
        <h3>Mastery</h3>
        <div className="bar" role="img" aria-label={segments.map((g) => `${g.n} ${g.label.toLowerCase()}`).join(', ')}>
          {segments.map((g) => (
            <div key={g.key} className={`seg ${g.key}`} style={{ width: `${pct(g.n)}%` }} />
          ))}
        </div>
        <ul className="legend">
          {segments.map((g) => (
            <li key={g.key}>
              <span className={`dot ${g.key}`} /> {g.label} <strong>{g.n}</strong>
            </li>
          ))}
        </ul>
        <p className="mute">Mastered means the scheduler expects you to remember the position for 21 days or more. A mistake sends a position back to learning.</p>
      </section>

      {armed ? (
        <div className="row">
          <button type="button" className="btn danger" onClick={() => (onReset(), setArmed(false))}>
            Erase progress for this repertoire
          </button>
          <button type="button" className="btn ghost" onClick={() => setArmed(false)}>
            Keep it
          </button>
        </div>
      ) : (
        <div>
          <button type="button" className="btn ghost" onClick={() => setArmed(true)}>
            Reset progress
          </button>
        </div>
      )}
    </div>
  );
}
```

## File: src/components/DrillView.tsx
```typescript
import type { CSSProperties } from 'react';
import { dueKeys } from '../domain/drill';
import type { IScheduler } from '../domain/scheduler';
import type { CardMap, Grade, PositionKey, Repertoire } from '../domain/types';
import { useDrill } from '../hooks/useDrill';
import { Board } from './Board';

interface Props {
  rep: Repertoire;
  cards: CardMap;
  scheduler: IScheduler;
  onGrade: (key: PositionKey, grade: Grade, clean: boolean) => void;
}

const GREEN: CSSProperties = { background: 'rgba(76, 183, 130, 0.75)' };
const RED: CSSProperties = { background: 'rgba(229, 83, 75, 0.8)' };
const HINT: CSSProperties = { boxShadow: 'inset 0 0 0 5px rgba(242, 193, 78, 0.95)' };
const LAST: CSSProperties = { background: 'rgba(242, 193, 78, 0.3)' };

export function DrillView({ rep, cards, scheduler, onGrade }: Props) {
  const d = useDrill(rep, cards, scheduler, onGrade);
  const dueCount = dueKeys(rep, cards, Date.now(), scheduler).length;
  const orientation = rep.side === 'w' ? 'white' : 'black';

  const squareStyles: Record<string, CSSProperties> = {};
  if (d.lastMove) {
    squareStyles[d.lastMove.from] = LAST;
    squareStyles[d.lastMove.to] = LAST;
  }
  for (const sq of d.hintFrom) squareStyles[sq] = { ...squareStyles[sq], ...HINT };
  if (d.feedback) {
    const style = d.feedback.kind === 'correct' ? GREEN : RED;
    squareStyles[d.feedback.from] = style;
    squareStyles[d.feedback.to] = style;
  }
  const arrows = d.arrow ? [{ startSquare: d.arrow.from, endSquare: d.arrow.to, color: 'rgba(76, 183, 130, 0.9)' }] : [];
  const awaiting = d.phase === 'awaiting';
  const latest = d.played[d.played.length - 1];
  const notes = d.played.flatMap((m, i) => (m.comment ? [{ m, i }] : []));

  return (
    <div className="split">
      <div className="board-col">
        <Board
          position={d.key}
          orientation={orientation}
          onMove={awaiting ? d.tryMove : undefined}
          squareStyles={squareStyles}
          arrows={arrows}
        />
      </div>

      <div className="side-col stack">
        <section className="panel stack" aria-live="polite">
          <h2>{rep.name}</h2>
          {d.phase === 'idle' && (
            <>
              <p>
                {dueCount > 0
                  ? `${dueCount} position${dueCount === 1 ? '' : 's'} due. The opponent's replies play automatically; you play the repertoire move.`
                  : 'Nothing is due right now. You can still run a round to review.'}
              </p>
              <button type="button" className="btn primary" onClick={d.start}>
                Start drilling
              </button>
            </>
          )}
          {d.phase === 'stepping' && <p className="mute">Playing the line…</p>}
          {latest?.comment && d.phase !== 'idle' && (
            <p className="idea">
              <strong>{latest.san}</strong> {latest.comment}
            </p>
          )}
          {awaiting && (
            <>
              <p className="prompt">
                Your move as {rep.side === 'w' ? 'White' : 'Black'}.
                {d.wrongTries > 0 && <span className="bad"> Not in your repertoire. Try again.</span>}
              </p>
              <div className="row">
                <button type="button" className="btn" onClick={d.hint} disabled={d.hintFrom.length > 0}>
                  Hint
                </button>
                <button type="button" className="btn" onClick={d.reveal} disabled={d.arrow !== null}>
                  Reveal
                </button>
              </div>
              {(d.usedHint || d.arrow) && <p className="mute">Using a hint or reveal lowers how far this position moves forward.</p>}
            </>
          )}
          {d.phase === 'done' && (
            <>
              <p className="prompt">
                {d.summary.answered === 0
                  ? 'All caught up. Nothing is due.'
                  : `Round complete: ${d.summary.clean} of ${d.summary.answered} right on the first try.`}
              </p>
              <button type="button" className="btn primary" onClick={d.start}>
                {d.summary.answered === 0 ? 'Check again' : 'Next round'}
              </button>
            </>
          )}
        </section>

        <section className="panel stack">
          <h3>This round</h3>
          <ol className="moves" aria-label="Moves played">
            {d.played.length === 0 && <li className="mute">No moves yet</li>}
            {d.played.map((m, i) => (
              <li key={i}>
                <span className={`chip ${m.by}`}>
                  {i % 2 === 0 ? `${Math.floor(i / 2) + 1}. ` : ''}
                  {m.san}
                </span>
              </li>
            ))}
          </ol>
          {notes.length > 0 && (
            <ul className="notes" aria-label="Notes on moves played">
              {notes.map(({ m, i }) => (
                <li key={i}>
                  <strong>
                    {Math.floor(i / 2) + 1}
                    {i % 2 === 0 ? '.' : '...'} {m.san}
                  </strong>{' '}
                  {m.comment}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
```

## File: src/components/ErrorBoundary.tsx
```typescript
import { Component } from 'react';
import type { ErrorInfo, ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
}

/** Shows what went wrong instead of a blank page when a component throws while rendering. */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error(error, info.componentStack);
  }

  render(): ReactNode {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <div className="app">
        <div className="panel stack" role="alert">
          <h2>Something went wrong</h2>
          <p className="error">{error.message}</p>
          <p className="mute">Your saved progress is untouched. Reloading usually fixes it.</p>
          <div className="row">
            <button type="button" className="btn primary" onClick={() => location.reload()}>
              Reload
            </button>
          </div>
        </div>
      </div>
    );
  }
}
```

## File: src/components/EvalBar.tsx
```typescript
import { formatScore, whiteShare } from '../domain/engine';
import type { EngineScore } from '../domain/engine';

interface Props {
  /** Evaluation from White's point of view; null before the engine has said anything. */
  score: EngineScore | null;
  /** The side at the bottom of the board; its colour sits at the bottom of the bar too. */
  orientation: 'white' | 'black';
}

export function EvalBar({ score, orientation }: Props) {
  const share = whiteShare(score);
  const label = formatScore(score);
  const whiteAhead = share >= 0.5;
  return (
    <div
      className={`evalbar ${orientation}`}
      role="img"
      aria-label={`Evaluation ${label}. ${share === 0.5 ? 'Level.' : whiteAhead ? 'White is better.' : 'Black is better.'}`}
    >
      <div className="evalbar-black" style={{ flexGrow: 1 - share }} />
      <div className="evalbar-white" style={{ flexGrow: share }} />
      <span className={`evalbar-label ${whiteAhead ? 'on-white' : 'on-black'}`}>{label}</span>
    </div>
  );
}
```

## File: src/components/ExploreView.tsx
```typescript
import { useEffect, useMemo, useState } from 'react';
import { uciSquares } from '../domain/moves';
import { buildOutline } from '../domain/outline';
import { movesAt } from '../domain/repertoire';
import type { IScheduler } from '../domain/scheduler';
import type { CardMap, Repertoire, RepertoireNode } from '../domain/types';
import { Board } from './Board';
import { MoveTreePanel } from './MoveTreePanel';

interface Props {
  rep: Repertoire;
  cards: CardMap;
  scheduler: IScheduler;
  /** Start a sparring game from the position now on the board. */
  onSpar: (path: readonly RepertoireNode[]) => void;
}

export function ExploreView({ rep, cards, scheduler, onSpar }: Props) {
  const [path, setPath] = useState<RepertoireNode[]>([]);
  const [flipped, setFlipped] = useState(false);

  useEffect(() => {
    setPath([]);
    setFlipped(false);
  }, [rep]);

  const rows = useMemo(() => buildOutline(rep, cards, scheduler, Date.now()), [rep, cards, scheduler]);
  const selectedId = path.length === 0 ? null : path.map((n) => n.uci).join(' ');
  const last = path[path.length - 1];
  const key = last ? last.nextFen : rep.startFen;
  const options = movesAt(rep, key);
  const base = rep.side === 'w' ? 'white' : 'black';
  const orientation = (flipped ? (base === 'white' ? 'black' : 'white') : base) as 'white' | 'black';
  const lastSquares = last ? uciSquares(last.uci) : null;
  const squareStyles = lastSquares
    ? { [lastSquares.from]: { background: 'rgba(242,193,78,.35)' }, [lastSquares.to]: { background: 'rgba(242,193,78,.5)' } }
    : {};

  return (
    <div className="split">
      <div className="board-col">
        <Board position={key} orientation={orientation} squareStyles={squareStyles} />
        <div className="row">
          <button type="button" className="btn ghost" disabled={path.length === 0} onClick={() => setPath((p) => p.slice(0, -1))}>
            Back
          </button>
          <button type="button" className="btn ghost" disabled={path.length === 0} onClick={() => setPath([])}>
            Start
          </button>
          <button type="button" className="btn ghost" onClick={() => setFlipped((f) => !f)}>
            Flip board
          </button>
          <button type="button" className="btn" onClick={() => onSpar(path)}>
            Spar from here
          </button>
        </div>
      </div>

      <div className="side-col stack">
        <section className="panel stack">
          <h2>{rep.name}</h2>
          <ol className="moves" aria-label="Moves so far">
            {path.length === 0 && <li className="mute">Start position</li>}
            {path.map((n, i) => (
              <li key={i}>
                <button type="button" className="chip" onClick={() => setPath((p) => p.slice(0, i + 1))}>
                  {i % 2 === 0 ? `${Math.floor(i / 2) + 1}. ` : ''}
                  {n.san}
                </button>
              </li>
            ))}
          </ol>
          {last?.comment && <p className="idea">{last.comment}</p>}
        </section>

        <section className="panel stack">
          <h3>{options.length === 0 ? 'End of this line' : 'Continue with'}</h3>
          <div className="row">
            {options.map((n) => (
              <button key={n.uci} type="button" className="btn" onClick={() => setPath((p) => [...p, n])}>
                {n.san}
              </button>
            ))}
          </div>
          {options.some((n) => n.comment) && (
            <ul className="notes">
              {options
                .filter((n) => n.comment)
                .map((n) => (
                  <li key={n.uci}>
                    <strong>{n.san}</strong> {n.comment}
                  </li>
                ))}
            </ul>
          )}
        </section>

        <MoveTreePanel rows={rows} selectedId={selectedId} onSelect={(p) => setPath([...p])} />
      </div>
    </div>
  );
}
```

## File: src/components/MistakeDrillView.tsx
```typescript
import { useMemo, useState } from 'react';
import type { CSSProperties } from 'react';
import { gradeAttempt } from '../domain/drill';
import { isBestMove, dueMistakes } from '../domain/mistakes';
import type { MistakeDeck, MistakeItem } from '../domain/mistakes';
import { resolveUserMove, uciSquares } from '../domain/moves';
import type { IScheduler } from '../domain/scheduler';
import type { CardMap, Grade, PositionKey } from '../domain/types';
import { Board } from './Board';

interface Props {
  deck: MistakeDeck;
  cards: CardMap;
  scheduler: IScheduler;
  /** Drill only these positions (this game's mistakes); null drills everything that is due. */
  only: ReadonlySet<PositionKey> | null;
  onGrade: (key: PositionKey, grade: Grade) => void;
  onRemove: (key: PositionKey) => void;
  onExit: () => void;
}

interface Attempt {
  wrongTries: number;
  usedHint: boolean;
  revealed: boolean;
  graded: boolean;
  solved: boolean;
  wrong: { from: string; to: string } | null;
}

const FRESH: Attempt = { wrongTries: 0, usedHint: false, revealed: false, graded: false, solved: false, wrong: null };
const GREEN: CSSProperties = { background: 'rgba(76, 183, 130, 0.75)' };
const RED: CSSProperties = { background: 'rgba(229, 83, 75, 0.8)' };
const HINT: CSSProperties = { boxShadow: 'inset 0 0 0 5px rgba(242, 193, 78, 0.95)' };

export function MistakeDrillView({ deck, cards, scheduler, only, onGrade, onRemove, onExit }: Props) {
  // The queue is fixed when the drill opens, so grading a card does not reshuffle the one on screen.
  const queue = useMemo<MistakeItem[]>(() => dueMistakes(deck, cards, Date.now(), scheduler, only ?? undefined), []); // eslint-disable-line react-hooks/exhaustive-deps
  const [index, setIndex] = useState(0);
  const [attempt, setAttempt] = useState<Attempt>(FRESH);
  const [clean, setClean] = useState(0);
  const [removed, setRemoved] = useState<ReadonlySet<PositionKey>>(new Set());

  const item = queue[index];
  const done = item === undefined;

  const grade = (a: Attempt, solving: boolean): void => {
    if (a.graded || !item) return;
    onGrade(item.key, gradeAttempt({ wrongTries: a.wrongTries, usedHint: a.usedHint, revealed: a.revealed }));
    a.graded = true;
    if (solving && a.wrongTries === 0 && !a.usedHint && !a.revealed) setClean((c) => c + 1);
  };

  const tryMove = (from: string, to: string): boolean => {
    if (!item || attempt.solved) return false;
    const resolved = resolveUserMove(item.key, from, to, { promotion: 'q' });
    if (!resolved) return false;
    const next = { ...attempt };
    if (isBestMove(item, resolved.uci)) {
      grade(next, true);
      next.solved = true;
      next.wrong = null;
      setAttempt(next);
      return true;
    }
    next.wrongTries += 1;
    next.wrong = { from, to };
    grade(next, false); // a wrong move lapses the card straight away
    setAttempt(next);
    return false;
  };

  const advance = () => {
    setAttempt(FRESH);
    setIndex((i) => i + 1);
  };

  if (done) {
    return (
      <section className="panel stack">
        <h2>Mistake drill</h2>
        <p className="prompt">
          {queue.length === 0 ? 'Nothing is due.' : `Done: ${clean} of ${queue.length} right on the first try.`}
        </p>
        <div className="row">
          <button type="button" className="btn primary" onClick={onExit}>
            Back to sparring
          </button>
        </div>
      </section>
    );
  }

  const best = uciSquares(item.bestUci);
  const squareStyles: Record<string, CSSProperties> = {};
  if (attempt.usedHint) squareStyles[best.from] = HINT;
  if (attempt.wrong) {
    squareStyles[attempt.wrong.from] = RED;
    squareStyles[attempt.wrong.to] = RED;
  }
  if (attempt.solved) {
    squareStyles[best.from] = GREEN;
    squareStyles[best.to] = GREEN;
  }
  const arrows = attempt.revealed || attempt.solved ? [{ startSquare: best.from, endSquare: best.to, color: 'rgba(76, 183, 130, 0.9)' }] : [];

  return (
    <div className="split">
      <div className="board-col">
        <Board
          position={item.key}
          orientation={item.side === 'w' ? 'white' : 'black'}
          onMove={attempt.solved ? undefined : tryMove}
          squareStyles={squareStyles}
          arrows={arrows}
        />
      </div>
      <div className="side-col stack">
        <section className="panel stack" aria-live="polite">
          <h2>Mistake drill</h2>
          <p className="mute">
            Position {index + 1} of {queue.length}
          </p>
          <p className="prompt">Find the engine's move as {item.side === 'w' ? 'White' : 'Black'}.</p>
          <p className="mute">
            Last time you played <strong>{item.playedSan}</strong> here, losing about {(item.lossCp / 100).toFixed(1)} pawns.
          </p>
          {attempt.wrongTries > 0 && !attempt.solved && <p className="bad">Not the engine's move. Try again.</p>}
          {attempt.solved && (
            <p className="idea">
              Yes: <strong>{item.bestSan}</strong>.
            </p>
          )}
          {!attempt.solved && (
            <div className="row">
              <button type="button" className="btn" disabled={attempt.usedHint} onClick={() => setAttempt({ ...attempt, usedHint: true })}>
                Hint
              </button>
              <button
                type="button"
                className="btn"
                disabled={attempt.revealed}
                onClick={() => {
                  const next = { ...attempt, revealed: true, wrong: null };
                  grade(next, false);
                  setAttempt(next);
                }}
              >
                Reveal
              </button>
            </div>
          )}
          {(attempt.solved || attempt.revealed) && (
            <div className="row">
              <button type="button" className="btn primary" onClick={advance}>
                {index + 1 < queue.length ? 'Next position' : 'Finish'}
              </button>
              {removed.has(item.key) ? (
                <span className="mute">Removed from the deck.</span>
              ) : (
                <button
                  type="button"
                  className="btn ghost"
                  onClick={() => {
                    onRemove(item.key);
                    setRemoved(new Set([...removed, item.key]));
                  }}
                >
                  Remove from deck
                </button>
              )}
            </div>
          )}
        </section>
        <button type="button" className="btn ghost" onClick={onExit}>
          Stop drilling
        </button>
      </div>
    </div>
  );
}
```

## File: src/components/MoveTreePanel.tsx
```typescript
import type { NodeStatus, OutlineRow } from '../domain/outline';
import type { RepertoireNode } from '../domain/types';

interface Props {
  rows: readonly OutlineRow[];
  /** Id of the row for the position currently on the board, if it is in the outline. */
  selectedId: string | null;
  onSelect: (path: readonly RepertoireNode[]) => void;
}

const STATUS_LABEL: Record<NodeStatus, string> = {
  new: 'New',
  learning: 'Learning',
  due: 'Due',
  mastered: 'Mastered',
};
const LEGEND: NodeStatus[] = ['new', 'learning', 'due', 'mastered'];

export function MoveTreePanel({ rows, selectedId, onSelect }: Props) {
  return (
    <section className="panel stack">
      <h3>Move tree</h3>
      <ul className="legend" aria-label="Colour key">
        {LEGEND.map((s) => (
          <li key={s}>
            <span className={`dot ${s}`} />
            {STATUS_LABEL[s]}
          </li>
        ))}
        <li className="mute">Your moves are coloured; the opponent's are plain.</li>
      </ul>
      <ul className="tree" aria-label="Repertoire move tree">
        {rows.map((row) => {
          const selected = row.id === selectedId;
          const cls = ['tree-row', row.status ?? 'opponent', selected ? 'selected' : ''].filter(Boolean).join(' ');
          return (
            <li key={row.id} style={{ paddingLeft: `${Math.min(row.depth, 14) * 14}px` }}>
              <button
                type="button"
                className={cls}
                aria-current={selected ? 'true' : undefined}
                onClick={() => onSelect(row.path)}
              >
                <span className="tree-no">{row.label}</span>
                <span className="tree-san">{row.san}</span>
                {row.status && <span className={`tag ${row.status}`}>{STATUS_LABEL[row.status]}</span>}
                {row.transposition && (
                  <span className="badge" title={`Also reached by ${row.transposition.alsoVia}`}>
                    Transposition
                  </span>
                )}
                {row.repeated && <span className="mute tree-note">continues with {row.transposition?.alsoVia}</span>}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
```

## File: src/components/RepertoirePicker.tsx
```typescript
import { useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import { dueKeys } from '../domain/drill';
import { parsePgn } from '../domain/pgn';
import type { PgnError } from '../domain/pgn';
import { guessUserSide, userPositions } from '../domain/repertoire';
import { checkRepertoireIntegrity } from '../domain/repertoireIntegrity';
import type { IScheduler } from '../domain/scheduler';
import type { CardMap, PgnSource, Side } from '../domain/types';
import type { RepertoireEntry } from '../hooks/useRepertoires';

interface Props {
  entries: RepertoireEntry[];
  selectedId: string;
  cards: CardMap;
  scheduler: IScheduler;
  onSelect: (id: string) => void;
  onImport: (source: PgnSource) => void;
  onRemove: (id: string) => void;
}

/** A repertoire is a few hundred moves; a game database would freeze the page while parsing. */
const MAX_PGN_CHARS = 1_000_000;

const SAMPLE = '1. e4 e5 2. Nf3 Nc6 3. Bb5 {The Ruy Lopez.} a6 (3... Nf6 4. O-O) 4. Ba4 Nf6 5. O-O';

function describeError(e: PgnError): string {
  const where = e.ply ? ` (ply ${e.ply}${e.token ? `, "${e.token}"` : ''})` : '';
  return `${e.message}${where}`;
}

export function RepertoirePicker({ entries, selectedId, cards, scheduler, onSelect, onImport, onRemove }: Props) {
  const [name, setName] = useState('');
  const [pgn, setPgn] = useState('');
  const [side, setSide] = useState<Side>('w');
  const [sideTouched, setSideTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [armed, setArmed] = useState<string | null>(null);

  const onPgnChange = (text: string) => {
    setPgn(text);
    setError(null);
    if (text.length > MAX_PGN_CHARS) {
      setError('That PGN is too large (over 1 MB). Import a repertoire file, not a game database.');
      return;
    }
    if (sideTouched) return;
    const probe = parsePgn(text, 'w', 'probe');
    if (probe.ok) setSide(guessUserSide(probe.value));
  };

  const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;
    try {
      onPgnChange(await file.text());
    } catch {
      setError('That file could not be read.');
    }
    input.value = '';
    if (!name) setName(file.name.replace(/\.pgn$/i, ''));
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const title = name.trim() || 'Custom repertoire';
    const id = `custom-${Date.now()}`;
    if (pgn.length > MAX_PGN_CHARS) {
      setError('That PGN is too large (over 1 MB). Import a repertoire file, not a game database.');
      return;
    }
    const parsed = parsePgn(pgn, side, title, id);
    if (!parsed.ok) {
      setError(describeError(parsed.error));
      return;
    }
    const issues = checkRepertoireIntegrity(parsed.value);
    if (issues.length > 0) {
      setError(`Integrity check failed: ${issues[0].detail}`);
      return;
    }
    onImport({ id, name: title, side, pgn });
    setName('');
    setPgn('');
    setSideTouched(false);
    setError(null);
  };

  const now = Date.now();
  return (
    <div className="stack-lg">
      <ul className="cards" aria-label="Repertoires">
        {entries.map(({ rep, builtin }) => {
          const total = userPositions(rep).length;
          const due = dueKeys(rep, cards, now, scheduler).length;
          const active = rep.id === selectedId;
          return (
            <li key={rep.id} className={active ? 'card active' : 'card'}>
              <button type="button" className="card-main" aria-pressed={active} onClick={() => onSelect(rep.id)}>
                <span className="card-title">{rep.name}</span>
                <span className="card-meta">
                  as {rep.side === 'w' ? 'White' : 'Black'} · {total} positions · {due} due
                </span>
              </button>
              {!builtin &&
                (armed === rep.id ? (
                  <span className="row">
                    <button type="button" className="btn danger" onClick={() => onRemove(rep.id)}>
                      Delete
                    </button>
                    <button type="button" className="btn ghost" onClick={() => setArmed(null)}>
                      Keep
                    </button>
                  </span>
                ) : (
                  <button type="button" className="btn ghost" onClick={() => setArmed(rep.id)}>
                    Remove
                  </button>
                ))}
            </li>
          );
        })}
      </ul>

      <form className="panel stack" onSubmit={submit}>
        <h2>Import a PGN</h2>
        <p className="mute">Variations in ( ) become alternative lines. Every move is checked for legality before it is saved.</p>
        <label>
          Name
          <input id="import-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="My Ruy Lopez" />
        </label>
        <fieldset>
          <legend>You play</legend>
          <label className="inline">
            <input type="radio" name="side" checked={side === 'w'} onChange={() => (setSide('w'), setSideTouched(true))} /> White
          </label>
          <label className="inline">
            <input type="radio" name="side" checked={side === 'b'} onChange={() => (setSide('b'), setSideTouched(true))} /> Black
          </label>
        </fieldset>
        <label>
          PGN
          <textarea id="import-pgn" rows={6} value={pgn} onChange={(e) => onPgnChange(e.target.value)} placeholder={SAMPLE} spellCheck={false} />
        </label>
        <div className="row">
          <label className="btn ghost file">
            Choose .pgn file
            <input type="file" accept=".pgn,.txt,text/plain" onChange={onFile} hidden />
          </label>
          <button type="button" className="btn ghost" onClick={() => onPgnChange(SAMPLE)}>
            Use sample
          </button>
          <button type="submit" className="btn primary" disabled={pgn.trim() === ''}>
            Import
          </button>
        </div>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
      </form>
    </div>
  );
}
```

## File: src/components/SparringView.tsx
```typescript
import { useMemo, useState } from 'react';
import type { CSSProperties } from 'react';
import { evalForDisplay } from '../domain/sparring';
import type { SparringConfig } from '../domain/sparring';
import { describeResult, eloLabel, labelMoves } from '../domain/sparringText';
import { formatScore, scoreToWhite } from '../domain/engine';
import { toPositionKey } from '../domain/fen';
import { uciSquares } from '../domain/moves';
import { buildOutline, pathText } from '../domain/outline';
import { dueMistakes, mistakesFromReview } from '../domain/mistakes';
import type { MistakeDeck, MistakeItem } from '../domain/mistakes';
import type { AnalysedMove, MoveClass } from '../domain/review';
import type { IScheduler } from '../domain/scheduler';
import { sideToMove } from '../domain/fen';
import type { CardMap, Grade, PositionKey, Repertoire, RepertoireNode, Side } from '../domain/types';
import { useSparring } from '../hooks/useSparring';
import { Board } from './Board';
import { EvalBar } from './EvalBar';
import { MistakeDrillView } from './MistakeDrillView';
import { MoveTreePanel } from './MoveTreePanel';

const ELO_MIN = 1320;
const ELO_MAX = 3190;
const MOVETIME_MS = 700;
const EVAL_MOVETIME_MS = 300;
const PRESETS = [1320, 1600, 2000, 2400, 2800, 3190];

const BEST_ARROW = 'rgba(76, 183, 130, 0.9)';
const PLAYED_ARROW = 'rgba(229, 83, 75, 0.85)';
const LAST: CSSProperties = { background: 'rgba(242, 193, 78, 0.3)' };
const CLASS_LABEL: Record<MoveClass, string> = {
  best: 'Best',
  good: 'Good',
  inaccuracy: 'Inaccuracy',
  mistake: 'Mistake',
  blunder: 'Blunder',
};

interface Props {
  rep: Repertoire;
  cards: CardMap;
  scheduler: IScheduler;
  /** A position in the repertoire chosen elsewhere (Explore's "Spar from here"). */
  initialPath: readonly RepertoireNode[] | null;
  deck: MistakeDeck;
  mistakeCards: CardMap;
  onSaveMistakes: (items: MistakeItem[]) => void;
  onGradeMistake: (key: PositionKey, grade: Grade) => void;
  onRemoveMistake: (key: PositionKey) => void;
}

export default function SparringView(props: Props) {
  const { rep, cards, scheduler, initialPath, deck, mistakeCards } = props;
  const sp = useSparring();
  const { state } = sp;

  const [elo, setEloValue] = useState(1600);
  const [userSide, setUserSide] = useState<Side>(rep.side);
  const [fromLine, setFromLine] = useState(initialPath !== null && initialPath.length > 0);
  const [path, setPath] = useState<readonly RepertoireNode[]>(initialPath ?? []);
  const [drill, setDrill] = useState<{ only: ReadonlySet<PositionKey> | null } | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const [saved, setSaved] = useState(false);

  const rows = useMemo(() => buildOutline(rep, cards, scheduler, Date.now()), [rep, cards, scheduler]);
  const startKey = path.length > 0 ? path[path.length - 1].nextFen : rep.startFen;
  const startBlack = sideToMove(rep.startFen) === 'b';
  const leadText = path.length > 0 ? pathText(path, startBlack) : '';

  const dueCount = dueMistakes(deck, mistakeCards, Date.now(), scheduler).length;
  const deckSize = Object.keys(deck).length;

  if (drill) {
    return (
      <MistakeDrillView
        deck={deck}
        cards={mistakeCards}
        scheduler={scheduler}
        only={drill.only}
        onGrade={props.onGradeMistake}
        onRemove={props.onRemoveMistake}
        onExit={() => setDrill(null)}
      />
    );
  }

  const config = state.config;
  const side = config?.userSide ?? userSide;
  const orientation = side === 'w' ? 'white' : 'black';
  const playing = state.phase === 'your-turn' || state.phase === 'engine-turn' || state.phase === 'starting';
  const over = state.phase === 'over';
  const review = sp.reviewRun.review;
  const flagged = review?.flagged ?? [];
  const shown: AnalysedMove | null = picked !== null ? (flagged[picked] ?? null) : null;

  const begin = () => {
    // The position key has no move counter; derive it from the moves played so the move list is numbered properly.
    const fullmove = Math.floor((path.length + (startBlack ? 1 : 0)) / 2) + 1;
    const next: SparringConfig = {
      startFen: `${startKey} 0 ${fullmove}`,
      userSide,
      elo,
      movetimeMs: MOVETIME_MS,
      evalMovetimeMs: EVAL_MOVETIME_MS,
      lead: fromLine ? leadText : undefined,
    };
    setPicked(null);
    setSaved(false);
    sp.start(next);
  };

  const changeElo = (value: number) => {
    const clamped = Math.min(ELO_MAX, Math.max(ELO_MIN, Math.round(value)));
    setEloValue(clamped);
    if (state.phase !== 'idle') sp.setElo(clamped);
  };

  // What the board shows: the review position when one is picked, the game otherwise, a preview in setup.
  let boardKey: PositionKey = startKey;
  let squareStyles: Record<string, CSSProperties> = {};
  const arrows: { startSquare: string; endSquare: string; color: string }[] = [];
  if (shown) {
    boardKey = toPositionKey(shown.fenBefore);
    if (shown.bestUci) arrows.push({ ...arrowOf(shown.bestUci), color: BEST_ARROW });
    arrows.push({ ...arrowOf(shown.uci), color: PLAYED_ARROW });
  } else if (state.phase !== 'idle') {
    boardKey = toPositionKey(state.fen);
    if (state.lastMove) squareStyles = { [state.lastMove.from]: LAST, [state.lastMove.to]: LAST };
  }
  const canMove = state.phase === 'your-turn' && !shown;
  // A review score is from your side; the bar wants White's point of view.
  const whiteScore = shown ? scoreToWhite(shown.evalBest, side) : evalForDisplay(state);

  const labels = config ? labelMoves(config.startFen, state.moves) : [];

  return (
    <div className="split">
      <div className="board-col">
        <div className="board-with-bar">
          <EvalBar score={whiteScore} orientation={orientation} />
          <Board position={boardKey} orientation={orientation} onMove={canMove ? sp.userMove : undefined} squareStyles={squareStyles} arrows={arrows} />
        </div>
        {shown && <p className="mute">Showing the position before your move. Green: engine's choice. Red: what you played.</p>}
      </div>

      <div className="side-col stack">
        {state.phase === 'idle' && (
          <SetupPanel
            rep={rep}
            engineStatus={sp.engineStatus}
            engineError={sp.engineError}
            onRetryEngine={sp.retryEngine}
            elo={elo}
            onElo={changeElo}
            userSide={userSide}
            onSide={setUserSide}
            fromLine={fromLine}
            onFromLine={setFromLine}
            leadText={leadText}
            canStart={sp.engineStatus === 'ready' && (!fromLine || path.length > 0)}
            onStart={begin}
            deckSize={deckSize}
            dueCount={dueCount}
            onDrillDeck={() => setDrill({ only: null })}
          />
        )}

        {state.phase === 'idle' && fromLine && (
          <MoveTreePanel
            rows={rows}
            selectedId={path.length > 0 ? path.map((n) => n.uci).join(' ') : null}
            onSelect={(p) => setPath([...p])}
          />
        )}

        {state.phase !== 'idle' && (
          <section className="panel stack" aria-live="polite">
            <h2>Sparring · {config?.elo} Elo</h2>
            {config?.lead && <p className="mute">Started from {config.lead}</p>}

            {state.phase === 'starting' && <p className="mute">Starting the engine…</p>}
            {state.phase === 'your-turn' && <p className="prompt">Your move as {side === 'w' ? 'White' : 'Black'}.</p>}
            {state.phase === 'engine-turn' && <p className="mute">The engine is thinking…</p>}
            {state.phase === 'error' && (
              <>
                <p role="alert" className="error">
                  {state.error}
                </p>
                <div className="row">
                  <button type="button" className="btn primary" onClick={sp.retry}>
                    Try again
                  </button>
                  <button type="button" className="btn ghost" onClick={sp.reset}>
                    Back to setup
                  </button>
                </div>
              </>
            )}
            {over && state.result && (
              <p className="prompt">{describeResult(state.result, side)}</p>
            )}

            {(playing || state.phase === 'error') && (
              <label className="stack">
                <span>
                  Engine strength: {config?.elo} ({eloLabel(config?.elo ?? elo)})
                </span>
                <input type="range" min={ELO_MIN} max={ELO_MAX} step={10} value={config?.elo ?? elo} onChange={(e) => changeElo(Number(e.target.value))} />
              </label>
            )}
            {playing && (
              <div className="row">
                <button type="button" className="btn" onClick={sp.resign}>
                  Resign
                </button>
                <button type="button" className="btn ghost" onClick={sp.restart}>
                  Restart
                </button>
                <button type="button" className="btn ghost" onClick={sp.reset}>
                  Change setup
                </button>
              </div>
            )}
            {state.evalWhite && playing && <p className="mute">Engine evaluation: {formatScore(state.evalWhite)} (White's view)</p>}
          </section>
        )}

        {state.phase !== 'idle' && (
          <section className="panel stack">
            <h3>Moves</h3>
            <ol className="moves" aria-label="Moves played">
              {labels.length === 0 && <li className="mute">No moves yet</li>}
              {labels.map((m, i) => (
                <li key={i}>
                  <span className={`chip ${m.by === 'you' ? 'you' : 'opponent'}`}>
                    {m.number && `${m.number} `}
                    {m.san}
                  </span>
                </li>
              ))}
            </ol>
          </section>
        )}

        {over && (
          <section className="panel stack">
            <h3>After the game</h3>
            {sp.reviewRun.status === 'idle' && (
              <>
                <p className="mute">The engine checks each of your moves at full strength and shows where you went wrong.</p>
                <div className="row">
                  <button type="button" className="btn primary" onClick={() => void sp.review(state.moves, side)}>
                    Review my mistakes
                  </button>
                  <button type="button" className="btn" onClick={sp.restart}>
                    Play again
                  </button>
                  <button type="button" className="btn ghost" onClick={sp.reset}>
                    New setup
                  </button>
                </div>
              </>
            )}
            {sp.reviewRun.status === 'running' && (
              <div className="stack">
                <p className="mute">
                  Analysing your moves… {sp.reviewRun.done} of {sp.reviewRun.total}
                </p>
                <progress max={Math.max(1, sp.reviewRun.total)} value={sp.reviewRun.done} />
              </div>
            )}
            {sp.reviewRun.status === 'failed' && (
              <p role="alert" className="error">
                {sp.reviewRun.error}
              </p>
            )}
            {review && (
              <ReviewList
                flagged={flagged}
                total={review.moves.length}
                counts={review.counts}
                picked={picked}
                onPick={setPicked}
                drillable={mistakesFromReview(review, Date.now())}
                saved={saved}
                onSaveAndDrill={(items) => {
                  props.onSaveMistakes(items);
                  setSaved(true);
                  setDrill({ only: new Set(items.map((i) => i.key)) });
                }}
                onAgain={sp.restart}
                onNewSetup={sp.reset}
              />
            )}
          </section>
        )}
      </div>
    </div>
  );
}

function arrowOf(uci: string): { startSquare: string; endSquare: string } {
  const { from, to } = uciSquares(uci);
  return { startSquare: from, endSquare: to };
}

interface SetupProps {
  rep: Repertoire;
  engineStatus: 'loading' | 'ready' | 'failed';
  engineError: string | null;
  onRetryEngine: () => void;
  elo: number;
  onElo: (n: number) => void;
  userSide: Side;
  onSide: (s: Side) => void;
  fromLine: boolean;
  onFromLine: (v: boolean) => void;
  leadText: string;
  canStart: boolean;
  onStart: () => void;
  deckSize: number;
  dueCount: number;
  onDrillDeck: () => void;
}

function SetupPanel(p: SetupProps) {
  return (
    <section className="panel stack">
      <h2>Spar against Stockfish</h2>
      {p.engineStatus === 'loading' && <p className="mute">Loading the engine (about 2 MB, once)…</p>}
      {p.engineStatus === 'failed' && (
        <>
          <p role="alert" className="error">
            {p.engineError}
          </p>
          <button type="button" className="btn" onClick={p.onRetryEngine}>
            Try loading again
          </button>
        </>
      )}

      <label className="stack">
        <span>
          Engine strength: <strong>{p.elo}</strong> ({eloLabel(p.elo)})
        </span>
        <input type="range" min={ELO_MIN} max={ELO_MAX} step={10} value={p.elo} onChange={(e) => p.onElo(Number(e.target.value))} />
        <span className="row">
          {PRESETS.map((e) => (
            <button key={e} type="button" className={e === p.elo ? 'btn primary' : 'btn ghost'} onClick={() => p.onElo(e)}>
              {e}
            </button>
          ))}
        </span>
      </label>

      <fieldset>
        <legend>You play</legend>
        <label className="inline">
          <input type="radio" name="spar-side" checked={p.userSide === 'w'} onChange={() => p.onSide('w')} /> White
        </label>
        <label className="inline">
          <input type="radio" name="spar-side" checked={p.userSide === 'b'} onChange={() => p.onSide('b')} /> Black
        </label>
      </fieldset>

      <fieldset>
        <legend>Start</legend>
        <label className="inline">
          <input type="radio" name="spar-start" checked={!p.fromLine} onChange={() => p.onFromLine(false)} /> From the beginning
        </label>
        <label className="inline">
          <input type="radio" name="spar-start" checked={p.fromLine} onChange={() => p.onFromLine(true)} /> From a position in {p.rep.name}
        </label>
      </fieldset>
      {p.fromLine && (
        <p className="mute">{p.leadText ? `Starting after ${p.leadText}.` : 'Pick a move in the tree below; you play on from there.'}</p>
      )}

      <div className="row">
        <button type="button" className="btn primary" disabled={!p.canStart} onClick={p.onStart}>
          Start sparring
        </button>
      </div>

      {p.deckSize > 0 && (
        <div className="stack">
          <h3>Mistake deck</h3>
          <p className="mute">
            {p.deckSize} position{p.deckSize === 1 ? '' : 's'} saved from past games · {p.dueCount} due
          </p>
          <div className="row">
            <button type="button" className="btn" disabled={p.dueCount === 0} onClick={p.onDrillDeck}>
              Drill due mistakes
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

interface ReviewProps {
  flagged: AnalysedMove[];
  total: number;
  counts: Record<MoveClass, number>;
  picked: number | null;
  onPick: (i: number | null) => void;
  drillable: MistakeItem[];
  saved: boolean;
  onSaveAndDrill: (items: MistakeItem[]) => void;
  onAgain: () => void;
  onNewSetup: () => void;
}

function ReviewList(p: ReviewProps) {
  return (
    <div className="stack">
      <p>
        Of your {p.total} moves: {p.counts.best + p.counts.good} fine, {p.counts.inaccuracy} inaccurate, {p.counts.mistake} mistakes,{' '}
        {p.counts.blunder} blunders.
      </p>
      {p.flagged.length === 0 && <p className="idea">No mistakes found. Well played.</p>}
      <ul className="review-list" aria-label="Moves to review">
        {p.flagged.map((m, i) => (
          <li key={m.ply}>
            <button type="button" className={`review-row ${m.cls}${p.picked === i ? ' selected' : ''}`} aria-pressed={p.picked === i} onClick={() => p.onPick(p.picked === i ? null : i)}>
              <span className={`tag ${m.cls}`}>{CLASS_LABEL[m.cls]}</span>
              <span>
                You played <strong>{m.san}</strong>; the engine preferred <strong>{m.bestSan ?? '?'}</strong>
              </span>
              <span className="mute">−{(m.lossCp / 100).toFixed(1)}</span>
            </button>
          </li>
        ))}
      </ul>
      <div className="row">
        {p.drillable.length > 0 ? (
          <button type="button" className="btn primary" onClick={() => p.onSaveAndDrill(p.drillable)}>
            {p.saved ? 'Drill them again' : `Save ${p.drillable.length} and drill them`}
          </button>
        ) : (
          p.flagged.length > 0 && <span className="mute">Only inaccuracies, so nothing was added to the drill deck.</span>
        )}
        <button type="button" className="btn" onClick={p.onAgain}>
          Play again
        </button>
        <button type="button" className="btn ghost" onClick={p.onNewSetup}>
          New setup
        </button>
      </div>
    </div>
  );
}
```

## File: src/domain/builtins.test.ts
```typescript
import { describe, expect, it } from 'vitest';
import { BUILTIN_SOURCES } from './builtins';
import { chessFromKey, START_KEY, sideToMove } from './fen';
import { parsePgn } from './pgn';
import { countMoves, movesAt, userPositions } from './repertoire';
import { checkRepertoireIntegrity } from './repertoireIntegrity';
import type { Repertoire } from './types';

function load(id: string): Repertoire {
  const src = BUILTIN_SOURCES.find((s) => s.id === id);
  if (!src) throw new Error(`Missing built-in repertoire "${id}"`);
  const r = parsePgn(src.pgn, src.side, src.name, src.id);
  if (!r.ok) throw new Error(`${src.name}: ${r.error.kind} ${r.error.message} (ply ${r.error.ply}, ${r.error.token})`);
  return r.value;
}

const EXPECTED = [
  { id: 'vienna-white', side: 'w', first: 'e4', minUser: 8 },
  { id: 'english-white', side: 'w', first: 'c4', minUser: 8 },
  { id: 'caro-kann-black', side: 'b', first: 'c6', minUser: 8 },
] as const;

describe('built-in repertoires', () => {
  it('ships exactly the three expected repertoires', () => {
    expect(BUILTIN_SOURCES.map((s) => s.id).sort()).toEqual(EXPECTED.map((e) => e.id).sort());
  });

  describe.each(EXPECTED)('$id', ({ id, side, first, minUser }) => {
    const rep = () => load(id);

    it('parses with every move legal (chess.js, strict SAN)', () => {
      expect(rep().side).toBe(side);
    });

    it('passes the integrity check: legal moves, correct UCI and positions, all reachable', () => {
      expect(checkRepertoireIntegrity(rep())).toEqual([]);
    });

    it('starts with the opening move that names it', () => {
      const r = rep();
      const start = side === 'w' ? movesAt(r, START_KEY) : movesAt(r, Object.keys(r.movesByFen).find((k) => sideToMove(k) === 'b')!);
      expect(start.map((n) => n.san)).toContain(first);
    });

    it('has enough user positions to drill', () => {
      expect(userPositions(rep()).length).toBeGreaterThanOrEqual(minUser);
    });

    it('covers several opponent replies somewhere', () => {
      const r = rep();
      const branching = Object.entries(r.movesByFen).filter(([k, n]) => sideToMove(k) !== r.side && n.length >= 2);
      expect(branching.length).toBeGreaterThanOrEqual(2);
    });

    it('always gives the user an answer to an opponent move, except where a line ends on the user\'s move', () => {
      const r = rep();
      for (const nodes of Object.values(r.movesByFen)) {
        for (const n of nodes) {
          const opponentJustMoved = sideToMove(n.nextFen) === r.side;
          if (opponentJustMoved) expect(movesAt(r, n.nextFen).length, `${n.san} leaves the user without a reply`).toBeGreaterThan(0);
        }
      }
    });

    it('explains its ideas with comments', () => {
      const r = rep();
      const commented = Object.values(r.movesByFen).flat().filter((n) => n.comment);
      expect(commented.length).toBeGreaterThanOrEqual(5);
      expect(countMoves(r)).toBeGreaterThan(minUser);
    });
  });
});

describe('special moves in the built-in repertoires', () => {
  const nodesOf = (id: string) => Object.values(load(id).movesByFen).flat();
  const flagsOf = (n: { fen: string; san: string }) =>
    chessFromKey(n.fen).moves({ verbose: true }).find((m) => m.san === n.san)?.flags ?? '';

  it('Vienna contains a genuine en passant capture (exf6)', () => {
    const ep = nodesOf('vienna-white').filter((n) => n.san === 'exf6');
    expect(ep).toHaveLength(1);
    expect(flagsOf(ep[0])).toContain('e');
    expect(ep[0].uci).toBe('e5f6');
  });

  it.each(['vienna-white', 'english-white', 'caro-kann-black'])('%s contains castling stored as a king move', (id) => {
    const castles = nodesOf(id).filter((n) => n.san === 'O-O' || n.san === 'O-O-O');
    expect(castles.length).toBeGreaterThan(0);
    for (const n of castles) {
      expect(['e1g1', 'e1c1', 'e8g8', 'e8c8']).toContain(n.uci);
      expect(flagsOf(n)).toMatch(/[kq]/);
    }
  });
});
```

## File: src/domain/builtins.ts
```typescript
import { parsePgn } from './pgn';
import type { PgnSource, Repertoire } from './types';

export type BuiltinSource = PgnSource;

const VIENNA = `
[Event "Vienna Game (White)"]

1. e4 e5 2. Nc3 {The Vienna Game: guard e4, keep the f-pawn free to advance and decide later where the king knight goes.}
2... Nf6
  (2... Nc6 3. Bc4 {Aim the bishop at f7.} Nf6
    (3... Bc5 4. Nf3 d6 5. d3 Nf6 6. Bg5 {Pin the knight and keep a solid centre.})
   4. d3 Bb4 5. Ne2 {The knight on c3 is pinned, so develop the other one.} d5 6. exd5 Nxd5 7. O-O {Castle and keep the pieces active.})
  (2... Bc5 3. Nf3 d6 4. Na4 {Trade off the strong bishop.} Bb6 5. Nxb6 axb6 6. d4 {Take the centre.})
3. f4 {The Vienna Gambit: strike at the centre at once.}
  (3. Bc4 Nxe4 4. Qh5 {Attack f7 and e5 together.} Nd6 5. Bb3 Nc6 6. Nb5 g6 7. Qf3 f5 8. Qd5 Qe7 9. Nxc7+ Kd8 10. Nxa8 {The Frankenstein-Dracula line: sharp, and good to know.})
3... d5 {Black counters in the centre.}
  (3... exf4 4. e5 {Gain time against the knight.} Qe7 5. Qe2 Ng8 6. Nf3 {Develop first, regain the f4 pawn later.})
4. fxe5 Nxe4 5. Nf3 {Develop and prepare d4.} Be7 6. d4 O-O 7. Bd3 f5 8. exf6 {En passant: the e5 pawn takes the f5 pawn as if it had moved one square.} Nxf6 9. O-O {White has the healthier pawn structure.}
`;

const ENGLISH = `
[Event "English Opening (White)"]

1. c4 {The English: fight for d5 from the flank and keep the centre flexible.} e5 {The reversed Sicilian.}
  (1... Nf6 2. Nc3 e5 3. Nf3 Nc6 4. g3 {This transposes into the main line below.})
  (1... c5 2. Nf3 Nf6 3. g3 b6 4. Bg2 Bb7 5. O-O e6 6. Nc3 Be7 7. d4 {Open the centre while the pieces are ready.} cxd4 8. Qxd4 d6 9. Rd1 {Rook to the file, pressure on d6.})
  (1... e6 2. Nc3 d5 3. cxd5 exd5 4. d4 Nf6 5. Bg5 Be7 6. e3 O-O 7. Bd3 Nbd7 8. Nf3 {A Queen's Gambit style set-up.})
2. Nc3 Nf6
  (2... Nc6 3. g3 g6 4. Bg2 Bg7 5. e3 d6 6. Nge2 {Solid and flexible: f3 and d4 come next.})
3. Nf3 Nc6 4. g3 {Prepare Bg2 and pressure on the long diagonal.} d5
  (4... Bb4 5. Nd5 {Trade the pinned knight on our terms.} Nxd5 6. cxd5 Nd4 7. Nxd4 exd4 8. Qb3 Bc5 9. Bg2 {Develop; the d4 pawn is weak.})
5. cxd5 Nxd5 6. Bg2 Nb6 7. O-O Be7 8. a3 {Make room for b4.} O-O 9. b4 {Gain queenside space.}
`;

const CARO_KANN = `
[Event "Caro-Kann Defence (Black)"]

1. e4 c6 {The Caro-Kann: prepare ...d5 while keeping the light-squared bishop free.}
2. d4
  (2. c4 d5 3. exd5 cxd5 4. cxd5 Nf6 5. Nc3 Nxd5 6. Nf3 Nc6 {The Panov: develop quickly against the isolated d4 pawn.})
  (2. Nc3 d5 3. Nf3 Bg4 4. h3 Bxf3 5. Qxf3 e6 {Solid; the bishop pair is worth less than the structure.})
2... d5 {Challenge the centre.}
3. Nc3
  (3. e5 Bf5 {Get the bishop out before ...e6.} 4. Nf3 e6 5. Be2 c5 6. O-O Nc6 {Attack the d4 pawn.})
  (3. exd5 cxd5 4. Bd3 Nc6 5. c3 Nf6 6. Bf4 g6 7. Nf3 Bg7 8. Nbd2 O-O 9. h3 Bf5 {Trade off White's good bishop.})
3... dxe4 4. Nxe4 Bf5 {The classical main line: the bishop leaves the pawn chain before e6.}
  (4... Nd7 5. Ng5 Ngf6 6. Bd3 e6 7. N1f3 Bd6 8. Qe2 h6 9. Ne4 Nxe4 10. Qxe4 Qc7 {Karpov's set-up: solid and hard to attack.})
5. Ng3 Bg6 6. h4 h6 7. Nf3 Nd7 8. h5 Bh7 9. Bd3 Bxd3 10. Qxd3 e6 {Black is solid, with ...Ngf6 and ...Qc7 to follow.}
`;

export const BUILTIN_SOURCES: BuiltinSource[] = [
  { id: 'vienna-white', name: 'Vienna Game', side: 'w', pgn: VIENNA },
  { id: 'english-white', name: 'English Opening', side: 'w', pgn: ENGLISH },
  { id: 'caro-kann-black', name: 'Caro-Kann Defence', side: 'b', pgn: CARO_KANN },
];

/** Parse every built-in PGN. The test suite guarantees these parse; a failure here is a programming error. */
export function loadBuiltinRepertoires(): Repertoire[] {
  return BUILTIN_SOURCES.map((s) => {
    const result = parsePgn(s.pgn, s.side, s.name, s.id);
    if (!result.ok) throw new Error(`Built-in "${s.name}" is invalid: ${result.error.message}`);
    return result.value;
  });
}
```

## File: src/domain/drill.test.ts
```typescript
import { describe, expect, it } from 'vitest';
import { chooseBranch, dueBelow, dueKeys, gradeAttempt, nextStep, reachableFrom } from './drill';
import { START_KEY } from './fen';
import { applySan } from './moves';
import { parsePgn } from './pgn';
import { movesAt, userPositions } from './repertoire';
import { fsrsScheduler as scheduler } from './fsrs';
import { DAY_MS } from './scheduler';
import type { CardMap, Repertoire } from './types';

const NOW = new Date(2026, 0, 10, 9).getTime();

function rep(pgn: string): Repertoire {
  const r = parsePgn(pgn, 'w', 'T');
  if (!r.ok) throw new Error(r.error.message);
  return r.value;
}

const play = (sans: string[]) => sans.reduce((k, s) => applySan(k, s)!.nextFen, START_KEY);
const later = (key: string): CardMap[string] => ({ ...scheduler.review(scheduler.newCard(key, NOW), 'good', NOW), dueAt: NOW + 3 * DAY_MS });

/** Everything not listed in `due` is scheduled in the future. */
function cardsExcept(r: Repertoire, due: string[]): CardMap {
  const cards: CardMap = {};
  for (const k of userPositions(r)) if (!due.includes(k)) cards[k] = later(k);
  return cards;
}

const R = rep('1. e4 e5 (1... c5 2. Nf3 d6) 2. Nf3 Nc6 3. Bb5');

describe('due positions', () => {
  it('treats every user position as due when there are no cards', () => {
    expect(dueKeys(R, {}, NOW, scheduler)).toHaveLength(userPositions(R).length);
  });

  it('finds the user positions below a branch', () => {
    expect(dueBelow(R, play(['e4', 'c5']), {}, NOW, scheduler)).toBe(1);
    expect(dueBelow(R, play(['e4', 'e5']), {}, NOW, scheduler)).toBe(2);
    expect(reachableFrom(R, START_KEY).size).toBeGreaterThan(5);
  });
});

describe('nextStep', () => {
  it('asks the user on a due start position', () => {
    const s = nextStep(R, START_KEY, {}, NOW, scheduler);
    expect(s.kind).toBe('user-due');
  });

  it('auto-plays the user\'s move on a position that is not due, toward a due one', () => {
    const target = play(['e4', 'e5', 'Nf3', 'Nc6']);
    const s = nextStep(R, START_KEY, cardsExcept(R, [target]), NOW, scheduler);
    expect(s).toMatchObject({ kind: 'user-auto', move: { san: 'e4' } });
  });

  it('chooses the opponent reply that leads to a due position', () => {
    const dueViaC5 = play(['e4', 'c5']);
    const s = nextStep(R, play(['e4']), cardsExcept(R, [dueViaC5]), NOW, scheduler);
    expect(s).toMatchObject({ kind: 'opponent', move: { san: 'c5' } });
    const dueViaE5 = play(['e4', 'e5']);
    expect(nextStep(R, play(['e4']), cardsExcept(R, [dueViaE5]), NOW, scheduler)).toMatchObject({ kind: 'opponent', move: { san: 'e5' } });
  });

  it('breaks ties between opponent replies by SAN, deterministically', () => {
    const even = rep('1. e4 e5 (1... c5 2. Nf3) 2. Nf3');
    expect(nextStep(even, play(['e4']), {}, NOW, scheduler)).toMatchObject({ kind: 'opponent', move: { san: 'c5' } });
  });

  it('prefers the opponent reply with more due positions below it', () => {
    expect(nextStep(R, play(['e4']), {}, NOW, scheduler)).toMatchObject({ kind: 'opponent', move: { san: 'e5' } });
  });

  it('ends when nothing is due', () => {
    expect(nextStep(R, START_KEY, cardsExcept(R, []), NOW, scheduler)).toEqual({ kind: 'end' });
  });

  it('ends at a leaf and on a revisited position', () => {
    const leaf = play(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5']);
    expect(nextStep(R, leaf, {}, NOW, scheduler)).toEqual({ kind: 'end' });
    expect(nextStep(R, START_KEY, {}, NOW, scheduler, new Set([START_KEY]))).toEqual({ kind: 'end' });
  });

  it('chooseBranch returns null when no branch has due positions', () => {
    expect(chooseBranch(R, movesAt(R, play(['e4'])), cardsExcept(R, []), NOW, scheduler)).toBeNull();
  });

  it('survives a repetition loop without hanging', () => {
    const loop = rep('1. Nf3 Nf6 2. Ng1 Ng8 3. Nf3 Nf6 4. d4');
    const visited = new Set<string>();
    let key = START_KEY;
    for (let i = 0; i < 20; i++) {
      const s = nextStep(loop, key, {}, NOW, scheduler, visited);
      if (s.kind === 'end') return;
      visited.add(key);
      const move = s.kind === 'user-due' ? s.moves[0] : s.move;
      key = move.nextFen;
    }
    throw new Error('did not terminate');
  });
});

describe('gradeAttempt', () => {
  it.each([
    [{ wrongTries: 0, usedHint: false, revealed: false }, 'good'],
    [{ wrongTries: 0, usedHint: true, revealed: false }, 'hard'],
    [{ wrongTries: 1, usedHint: false, revealed: false }, 'again'],
    [{ wrongTries: 1, usedHint: true, revealed: false }, 'again'],
    [{ wrongTries: 0, usedHint: false, revealed: true }, 'again'],
  ] as const)('%j -> %s', (attempt, grade) => {
    expect(gradeAttempt(attempt)).toBe(grade);
  });
});
```

## File: src/domain/drill.ts
```typescript
import { sideToMove } from './fen';
import { movesAt, userPositions } from './repertoire';
import type { IScheduler } from './scheduler';
import type { CardMap, Grade, PositionKey, Repertoire, RepertoireNode } from './types';

export function dueKeys(rep: Repertoire, cards: CardMap, now: number, scheduler: IScheduler): PositionKey[] {
  return userPositions(rep).filter((key) => scheduler.isDue(cards[key], now));
}

/** Every position reachable from `from` (inclusive). Cycle-safe, because transpositions can loop. */
export function reachableFrom(rep: Repertoire, from: PositionKey): Set<PositionKey> {
  const seen = new Set<PositionKey>([from]);
  const stack: PositionKey[] = [from];
  while (stack.length > 0) {
    const key = stack.pop()!;
    for (const n of movesAt(rep, key)) {
      if (!seen.has(n.nextFen)) {
        seen.add(n.nextFen);
        stack.push(n.nextFen);
      }
    }
  }
  return seen;
}

/** How many due user positions lie at or below `from`. */
export function dueBelow(
  rep: Repertoire,
  from: PositionKey,
  cards: CardMap,
  now: number,
  scheduler: IScheduler,
): number {
  const due = new Set(dueKeys(rep, cards, now, scheduler));
  let count = 0;
  for (const key of reachableFrom(rep, from)) if (due.has(key)) count++;
  return count;
}

/** The move leading to the most due positions; ties go to the alphabetically first SAN, so sessions are repeatable. */
export function chooseBranch(
  rep: Repertoire,
  nodes: readonly RepertoireNode[],
  cards: CardMap,
  now: number,
  scheduler: IScheduler,
): RepertoireNode | null {
  let best: RepertoireNode | null = null;
  let bestScore = 0;
  for (const n of [...nodes].sort((a, b) => a.san.localeCompare(b.san))) {
    const score = dueBelow(rep, n.nextFen, cards, now, scheduler);
    if (score > bestScore) {
      best = n;
      bestScore = score;
    }
  }
  return best;
}

export type DrillStep =
  | { kind: 'opponent'; move: RepertoireNode }
  | { kind: 'user-due'; moves: readonly RepertoireNode[] }
  | { kind: 'user-auto'; move: RepertoireNode }
  | { kind: 'end' };

/**
 * One step of a line walk from the start position.
 *  - Opponent to move: play the reply that leads to the most due positions.
 *  - User to move on a due position: ask the user.
 *  - User to move on a position that is not due: play the repertoire move toward due positions, for context.
 *  - Nothing due further down, a leaf, or a position already visited this round: the round ends.
 * `visited` guards against loops caused by repeated positions.
 */
export function nextStep(
  rep: Repertoire,
  key: PositionKey,
  cards: CardMap,
  now: number,
  scheduler: IScheduler,
  visited: ReadonlySet<PositionKey> = new Set(),
): DrillStep {
  const moves = movesAt(rep, key);
  if (moves.length === 0 || visited.has(key)) return { kind: 'end' };

  if (sideToMove(key) !== rep.side) {
    const move = chooseBranch(rep, moves, cards, now, scheduler);
    return move ? { kind: 'opponent', move } : { kind: 'end' };
  }
  if (scheduler.isDue(cards[key], now)) return { kind: 'user-due', moves };
  const move = chooseBranch(rep, moves, cards, now, scheduler);
  return move ? { kind: 'user-auto', move } : { kind: 'end' };
}

export interface AttemptSummary {
  wrongTries: number;
  usedHint: boolean;
  revealed: boolean;
}

/**
 * Any wrong move or a reveal is a lapse (interval reset). A hint alone is "hard". A clean first try is "good".
 */
export function gradeAttempt({ wrongTries, usedHint, revealed }: AttemptSummary): Grade {
  if (revealed || wrongTries > 0) return 'again';
  return usedHint ? 'hard' : 'good';
}
```

## File: src/domain/engine.test.ts
```typescript
import { describe, expect, it } from 'vitest';
import { EngineAbortError, formatScore, isAbortError, MATE_CP, scoreToCp, scoreToWhite, whiteScoreOf, whiteShare } from './engine';
import { FakeChessEngine, firstLegalUci, materialScore } from './fakeEngine';
import { START_FEN } from './fen';

const AFTER_E4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1';

describe('score helpers', () => {
  it('flips a side-to-move score to White\'s point of view', () => {
    expect(scoreToWhite({ kind: 'cp', value: 50 }, 'b')).toEqual({ kind: 'cp', value: -50 });
    expect(scoreToWhite({ kind: 'mate', value: 3 }, 'b')).toEqual({ kind: 'mate', value: -3 });
    expect(scoreToWhite({ kind: 'cp', value: 50 }, 'w')).toEqual({ kind: 'cp', value: 50 });
  });

  it('reads the side to move from a full FEN', () => {
    expect(whiteScoreOf({ bestMove: 'e7e5', score: { kind: 'cp', value: 30 } }, AFTER_E4)).toEqual({ kind: 'cp', value: -30 });
    expect(whiteScoreOf({ bestMove: null, score: null }, START_FEN)).toBeNull();
  });

  it('turns mate into a huge centipawn value that is closer to MATE_CP when the mate is nearer', () => {
    expect(scoreToCp({ kind: 'mate', value: 1 })).toBeGreaterThan(scoreToCp({ kind: 'mate', value: 8 }));
    expect(scoreToCp({ kind: 'mate', value: -2 })).toBeLessThan(-5000);
    expect(scoreToCp({ kind: 'mate', value: 1 })).toBeLessThanOrEqual(MATE_CP);
    expect(scoreToCp({ kind: 'cp', value: -120 })).toBe(-120);
  });

  it('gives a bar share of 50% when level, rising and bounded, and pinned for mate', () => {
    expect(whiteShare({ kind: 'cp', value: 0 })).toBe(0.5);
    expect(whiteShare(null)).toBe(0.5);
    expect(whiteShare({ kind: 'cp', value: 200 })).toBeGreaterThan(0.5);
    expect(whiteShare({ kind: 'cp', value: -200 })).toBeLessThan(0.5);
    expect(whiteShare({ kind: 'cp', value: 5000 })).toBeLessThan(1);
    expect(whiteShare({ kind: 'mate', value: 4 })).toBe(1);
    expect(whiteShare({ kind: 'mate', value: -4 })).toBe(0);
  });

  it('formats scores for the bar label', () => {
    expect(formatScore({ kind: 'cp', value: 35 })).toBe('+0.35');
    expect(formatScore({ kind: 'cp', value: -120 })).toBe('-1.20');
    expect(formatScore({ kind: 'cp', value: 0 })).toBe('0.00');
    expect(formatScore({ kind: 'mate', value: 3 })).toBe('M3');
    expect(formatScore({ kind: 'mate', value: -3 })).toBe('-M3');
    expect(formatScore(null)).toBe('0.00');
  });

  it('recognises abort errors', () => {
    expect(isAbortError(new EngineAbortError())).toBe(true);
    expect(isAbortError(new Error('x'))).toBe(false);
    expect(isAbortError('x')).toBe(false);
  });
});

describe('FakeChessEngine', () => {
  it('is deterministic and legal', async () => {
    const a = new FakeChessEngine();
    const first = await a.getBestMove(START_FEN, { movetimeMs: 10 });
    const second = await new FakeChessEngine().getBestMove(START_FEN, { movetimeMs: 10 });
    expect(first).toEqual(second);
    expect(first.bestMove).toBe(firstLegalUci(START_FEN));
    expect(a.calls).toHaveLength(1);
  });

  it('reports no move when the game is over', async () => {
    const mated = 'rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3';
    expect((await new FakeChessEngine().getBestMove(mated, { movetimeMs: 1 })).bestMove).toBeNull();
  });

  it('scores by material from the side to move', () => {
    expect(materialScore(START_FEN)).toEqual({ kind: 'cp', value: 0 });
    expect(materialScore('rnbqkbnr/ppp1pppp/8/3P4/8/8/PPPP1PPP/RNBQKBNR b KQkq - 0 2')).toEqual({ kind: 'cp', value: -100 });
  });

  it('rejects at once when the signal is already aborted', async () => {
    const c = new AbortController();
    c.abort();
    const e = new FakeChessEngine();
    await expect(e.getBestMove(START_FEN, { movetimeMs: 1, signal: c.signal })).rejects.toThrow(EngineAbortError);
    expect(e.aborted).toBe(1);
  });

  it('in manual mode stays pending until resolved, and can be aborted', async () => {
    const e = new FakeChessEngine({ manual: true });
    const c = new AbortController();
    const done = e.getBestMove(START_FEN, { movetimeMs: 1, signal: c.signal });
    const settled = vi_fn();
    done.then(settled, settled);
    await Promise.resolve();
    expect(e.pendingCount).toBe(1);
    expect(settled.count).toBe(0);
    c.abort();
    await expect(done).rejects.toThrow(EngineAbortError);
    expect(e.pendingCount).toBe(0);

    const again = e.getBestMove(START_FEN, { movetimeMs: 1 });
    e.resolveNext();
    expect((await again).bestMove).not.toBeNull();
  });

  it('rejects pending searches on dispose and counts calls', async () => {
    const e = new FakeChessEngine({ manual: true });
    const p = e.getBestMove(START_FEN, { movetimeMs: 1 });
    await e.dispose();
    await expect(p).rejects.toThrow(EngineAbortError);
    expect(e.disposeCount).toBe(1);
  });

  it('can fail to init', async () => {
    await expect(new FakeChessEngine({ failInit: new Error('no wasm') }).init()).rejects.toThrow('no wasm');
  });
});

function vi_fn() {
  const f = Object.assign(() => { f.count++; }, { count: 0 });
  return f;
}
```

## File: src/domain/engine.ts
```typescript
import { sideToMove } from './fen';
import type { Side } from './types';

/** An engine score, as UCI reports it: from the point of view of the side to move. */
export type EngineScore = { kind: 'cp'; value: number } | { kind: 'mate'; value: number };

export interface EngineOptions {
  /** Limit playing strength. Omit for full strength (used when reviewing games). */
  elo?: number;
  movetimeMs: number;
  /** Aborting stops the search; the promise then rejects with `EngineAbortError`. */
  signal?: AbortSignal;
}

export interface EngineMove {
  /** UCI move such as e2e4 or e7e8q; null when the position has no legal move. */
  bestMove: string | null;
  /** Score for the side to move in the searched position; null if the engine gave none. */
  score: EngineScore | null;
}

/**
 * The only thing the app knows about a chess engine. The real one speaks UCI to a WASM Stockfish in a Web Worker;
 * tests inject `FakeChessEngine`.
 */
export interface ChessEngine {
  /** Boot the engine. Safe to call more than once. */
  init(): Promise<void>;
  getBestMove(fen: string, options: EngineOptions): Promise<EngineMove>;
  /** Stop any search and free the engine. Safe to call more than once. */
  dispose(): Promise<void>;
}

export class EngineAbortError extends Error {
  constructor(message = 'The search was cancelled.') {
    super(message);
    this.name = 'AbortError';
  }
}

export function isAbortError(e: unknown): boolean {
  return e instanceof Error && e.name === 'AbortError';
}

/** Centipawn value used for forced mate when scores have to be compared or summed. */
export const MATE_CP = 10_000;

/** A score as centipawns. Mate counts as a huge score, slightly smaller the further away the mate is. */
export function scoreToCp(score: EngineScore): number {
  if (score.kind === 'cp') return score.value;
  const sign = score.value >= 0 ? 1 : -1;
  return sign * Math.max(MATE_CP - Math.abs(score.value) * 10, 5_000);
}

/** Convert a side-to-move score to White's point of view. */
export function scoreToWhite(score: EngineScore, toMove: Side): EngineScore {
  return toMove === 'w' ? score : { kind: score.kind, value: -score.value };
}

/** Score of the position in `fen`, from White's point of view. */
export function whiteScoreOf(move: EngineMove, fen: string): EngineScore | null {
  if (!move.score) return null;
  return scoreToWhite(move.score, sideToMove(fen.split(' ').slice(0, 4).join(' ')));
}

/** Share of the eval bar that belongs to White, 0..1. Smooth in centipawns, pinned at the ends for mate. */
export function whiteShare(score: EngineScore | null): number {
  if (!score) return 0.5;
  if (score.kind === 'mate') return score.value > 0 ? 1 : score.value < 0 ? 0 : 0.5;
  return 1 / (1 + Math.exp(-score.value / 400));
}

/** "+0.35", "-1.20", "M3" (White mates in 3), "-M3" (Black mates in 3). */
export function formatScore(score: EngineScore | null): string {
  if (!score) return '0.00';
  if (score.kind === 'mate') return score.value >= 0 ? `M${score.value}` : `-M${Math.abs(score.value)}`;
  const pawns = score.value / 100;
  return `${pawns > 0 ? '+' : ''}${pawns.toFixed(2)}`;
}
```

## File: src/domain/fakeEngine.ts
```typescript
import { Chess } from 'chess.js';
import { EngineAbortError } from './engine';
import type { ChessEngine, EngineMove, EngineOptions, EngineScore } from './engine';

const VALUE: Record<string, number> = { p: 100, n: 300, b: 300, r: 500, q: 900, k: 0 };

/** Material balance in centipawns for the side to move. */
export function materialScore(fen: string): EngineScore {
  const chess = new Chess(fen);
  let white = 0;
  for (const row of chess.board()) {
    for (const sq of row) if (sq) white += sq.color === 'w' ? VALUE[sq.type] : -VALUE[sq.type];
  }
  return { kind: 'cp', value: chess.turn() === 'w' ? white : -white };
}

/** The legal move with the smallest UCI string: arbitrary, but identical on every run. */
export function firstLegalUci(fen: string): string | null {
  const moves = new Chess(fen).moves({ verbose: true }).map((m) => m.lan);
  return moves.length === 0 ? null : moves.sort()[0];
}

export interface FakeEngineConfig {
  /** Choose the engine's move. Defaults to `firstLegalUci`. */
  pick?: (fen: string, options: EngineOptions) => string | null;
  /** Report a score. Defaults to material balance. */
  score?: (fen: string) => EngineScore | null;
  /** Searches stay pending until `resolveNext()` or an abort; for testing cancellation and races. */
  manual?: boolean;
  /** Make `init()` reject. */
  failInit?: Error;
}

interface Pending {
  resolve: () => void;
  reject: (e: Error) => void;
}

/** A fast, deterministic engine for tests. It plays legal moves and never spawns a worker. */
export class FakeChessEngine implements ChessEngine {
  readonly calls: { fen: string; options: EngineOptions }[] = [];
  initCount = 0;
  disposeCount = 0;
  aborted = 0;
  private readonly pending: Pending[] = [];

  constructor(private readonly config: FakeEngineConfig = {}) {}

  get pendingCount(): number {
    return this.pending.length;
  }

  async init(): Promise<void> {
    this.initCount++;
    if (this.config.failInit) throw this.config.failInit;
  }

  async getBestMove(fen: string, options: EngineOptions): Promise<EngineMove> {
    this.calls.push({ fen, options });
    const { signal } = options;
    if (signal?.aborted) {
      this.aborted++;
      throw new EngineAbortError();
    }
    if (this.config.manual) {
      await new Promise<void>((resolve, reject) => {
        const entry: Pending = { resolve, reject };
        this.pending.push(entry);
        signal?.addEventListener(
          'abort',
          () => {
            const i = this.pending.indexOf(entry);
            if (i >= 0) this.pending.splice(i, 1);
            this.aborted++;
            reject(new EngineAbortError());
          },
          { once: true },
        );
      });
    } else {
      await Promise.resolve();
      if (signal?.aborted) {
        this.aborted++;
        throw new EngineAbortError();
      }
    }
    const pick = this.config.pick ?? ((f: string) => firstLegalUci(f));
    const score = this.config.score ?? materialScore;
    return { bestMove: pick(fen, options), score: score(fen) };
  }

  /** Let the oldest pending search finish (manual mode). */
  resolveNext(): void {
    this.pending.shift()?.resolve();
  }

  async dispose(): Promise<void> {
    this.disposeCount++;
    for (const p of this.pending.splice(0)) p.reject(new EngineAbortError('The engine was disposed.'));
  }
}
```

## File: src/domain/fen.test.ts
```typescript
import { describe, expect, it } from 'vitest';
import { fullFenFromKey, sideToMove, START_FEN, START_KEY, toPositionKey } from './fen';

describe('toPositionKey', () => {
  it('keeps only the first four fields', () => {
    expect(toPositionKey(START_FEN)).toBe('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -');
    expect(START_KEY.split(' ')).toHaveLength(4);
  });

  it('ignores the halfmove and fullmove counters so transpositions share a key', () => {
    const a = toPositionKey('rnbqkbnr/pppppppp/8/8/8/5N2/PPPPPPPP/RNBQKB1R b KQkq - 1 1');
    const b = toPositionKey('rnbqkbnr/pppppppp/8/8/8/5N2/PPPPPPPP/RNBQKB1R b KQkq - 17 9');
    expect(a).toBe(b);
  });

  it('drops an en passant square when no pawn can capture on it', () => {
    const key = toPositionKey('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1');
    expect(key.split(' ')[3]).toBe('-');
  });

  it('keeps an en passant square when the capture is legal', () => {
    const key = toPositionKey('rnbqkbnr/ppp1pppp/8/8/3pP3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 3');
    expect(key.split(' ')[3]).toBe('e3');
  });

  it('rejects a FEN with too few fields', () => {
    expect(() => toPositionKey('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w')).toThrow();
  });
});

describe('helpers', () => {
  it('reads the side to move', () => {
    expect(sideToMove(START_KEY)).toBe('w');
    expect(sideToMove('8/8/8/8/8/8/8/K6k b - -')).toBe('b');
  });

  it('rebuilds a loadable FEN from a key', () => {
    expect(fullFenFromKey(START_KEY)).toBe(START_FEN);
  });
});
```

## File: src/domain/fen.ts
```typescript
import { Chess } from 'chess.js';
import type { PositionKey, Side } from './types';

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

/** Keep the en passant square only if some legal move actually captures en passant. */
function normaliseEnPassant(board: string, turn: string, castling: string, ep: string): string {
  if (ep === '-') return '-';
  try {
    const chess = new Chess(`${board} ${turn} ${castling} ${ep} 0 1`);
    const usable = chess.moves({ verbose: true }).some((m) => m.flags.includes('e'));
    return usable ? ep : '-';
  } catch {
    return '-';
  }
}

/** First four FEN fields, with the en passant field normalised so transpositions share one key. */
export function toPositionKey(fen: string): PositionKey {
  const parts = fen.trim().split(/\s+/);
  if (parts.length < 4) throw new Error(`Invalid FEN: "${fen}"`);
  const [board, turn, castling, ep] = parts;
  return [board, turn, castling, normaliseEnPassant(board, turn, castling, ep)].join(' ');
}

export function fullFenFromKey(key: PositionKey): string {
  return `${key} 0 1`;
}

export function chessFromKey(key: PositionKey): Chess {
  return new Chess(fullFenFromKey(key));
}

export function sideToMove(key: PositionKey): Side {
  return key.split(' ')[1] === 'b' ? 'b' : 'w';
}

export const START_KEY: PositionKey = toPositionKey(START_FEN);
```

## File: src/domain/fsrs.test.ts
```typescript
import { describe, expect, it } from 'vitest';
import { createFsrsScheduler, DEFAULT_PARAMS, fsrsScheduler } from './fsrs';
import { schedulerContract } from './scheduler.contract';
import { DAY_MS } from './scheduler';

schedulerContract('fsrs', () => fsrsScheduler);

const T0 = Date.UTC(2026, 0, 1, 12);
const days = (c: { dueAt: number }, from: number) => (c.dueAt - from) / DAY_MS;

describe('fsrs first review', () => {
  it('uses the initial stability weights: good = 3.173 days, hard ~1, again ~0.4', () => {
    const good = fsrsScheduler.review(fsrsScheduler.newCard('k', T0), 'good', T0);
    expect(good.stability).toBeCloseTo(3.173, 3);
    expect(days(good, T0)).toBe(3);
    const hard = fsrsScheduler.review(fsrsScheduler.newCard('k', T0), 'hard', T0);
    expect(hard.stability).toBeCloseTo(1.18385, 4);
    expect(days(hard, T0)).toBe(1);
    const again = fsrsScheduler.review(fsrsScheduler.newCard('k', T0), 'again', T0);
    expect(again.stability).toBeCloseTo(0.40255, 4);
    expect(again.dueAt).toBe(T0);
    expect(again.lapses).toBe(1);
  });

  it('sets initial difficulty from the grade: again hardest, good easier', () => {
    const d = (g: 'again' | 'hard' | 'good') => fsrsScheduler.review(fsrsScheduler.newCard('k', T0), g, T0).difficulty;
    expect(d('again')).toBeGreaterThan(d('hard'));
    expect(d('hard')).toBeGreaterThan(d('good'));
    expect(d('good')).toBeCloseTo(5.28, 1);
  });
});

describe('fsrs recall curve', () => {
  it('is 90% when exactly one stability has elapsed, 100% at once', () => {
    const c = fsrsScheduler.review(fsrsScheduler.newCard('k', T0), 'good', T0);
    expect(fsrsScheduler.retrievability(c, T0 + c.stability * DAY_MS)).toBeCloseTo(0.9, 5);
    expect(fsrsScheduler.retrievability(c, T0)).toBeCloseTo(1, 5);
  });

  it('honours a different requested retention (higher retention = shorter interval)', () => {
    const strict = createFsrsScheduler({ requestRetention: 0.97 });
    const lax = createFsrsScheduler({ requestRetention: 0.8 });
    const a = strict.review(strict.newCard('k', T0), 'good', T0);
    const b = lax.review(lax.newCard('k', T0), 'good', T0);
    expect(a.dueAt).toBeLessThan(b.dueAt);
  });
});

describe('fsrs later reviews', () => {
  const on = (grades: ('again' | 'hard' | 'good')[]) => {
    let c = fsrsScheduler.newCard('k', T0);
    let now = T0;
    for (const g of grades) {
      c = fsrsScheduler.review(c, g, now);
      now = c.dueAt;
    }
    return c;
  };

  it('grows stability on every on-time good review', () => {
    const a = on(['good']);
    const b = on(['good', 'good']);
    const c = on(['good', 'good', 'good']);
    expect(b.stability).toBeGreaterThan(a.stability);
    expect(c.stability).toBeGreaterThan(b.stability);
  });

  it('hard grows stability less than good, again shrinks it', () => {
    const base = on(['good', 'good']);
    const now = base.dueAt;
    const good = fsrsScheduler.review(base, 'good', now);
    const hard = fsrsScheduler.review(base, 'hard', now);
    const again = fsrsScheduler.review(base, 'again', now);
    expect(hard.stability).toBeGreaterThan(base.stability);
    expect(hard.stability).toBeLessThan(good.stability);
    expect(again.stability).toBeLessThan(base.stability);
  });

  it('keeps difficulty within 1..10 however it is graded', () => {
    let c = fsrsScheduler.newCard('k', T0);
    let now = T0;
    for (let i = 0; i < 40; i++) {
      c = fsrsScheduler.review(c, 'again', now);
      expect(c.difficulty).toBeGreaterThanOrEqual(1);
      expect(c.difficulty).toBeLessThanOrEqual(10);
    }
    for (let i = 0; i < 40; i++) {
      now = Math.max(now, c.dueAt) + DAY_MS;
      c = fsrsScheduler.review(c, 'good', now);
      expect(c.difficulty).toBeGreaterThanOrEqual(1);
      expect(c.difficulty).toBeLessThanOrEqual(10);
    }
  });

  it('a harder card gains less stability from the same review', () => {
    const easy = { ...on(['good', 'good']), difficulty: 2 };
    const hard = { ...easy, difficulty: 9 };
    expect(fsrsScheduler.review(easy, 'good', easy.dueAt).stability).toBeGreaterThan(
      fsrsScheduler.review(hard, 'good', hard.dueAt).stability,
    );
  });

  it('a late good review gains more stability than an on-time one', () => {
    const base = on(['good', 'good']);
    const onTime = fsrsScheduler.review(base, 'good', base.dueAt);
    const late = fsrsScheduler.review(base, 'good', base.dueAt + 10 * DAY_MS);
    expect(late.stability).toBeGreaterThan(onTime.stability);
  });

  it('a lapse never makes stability larger than before and counts once', () => {
    const base = on(['good', 'good', 'good']);
    const lapsed = fsrsScheduler.review(base, 'again', base.dueAt);
    expect(lapsed.stability).toBeLessThanOrEqual(base.stability);
    expect(lapsed.lapses).toBe(1);
    expect(lapsed.dueAt).toBe(base.dueAt);
  });

  it('treats a repeat within the same day with the short-term formula', () => {
    const first = fsrsScheduler.review(fsrsScheduler.newCard('k', T0), 'again', T0);
    const again = fsrsScheduler.review(first, 'good', T0 + 600_000);
    const expected = first.stability * Math.exp(DEFAULT_PARAMS.w[17] * (3 - 3 + DEFAULT_PARAMS.w[18]));
    expect(again.stability).toBeCloseTo(expected, 6);
  });

  it('never schedules a successful review for less than one day', () => {
    let c = fsrsScheduler.review(fsrsScheduler.newCard('k', T0), 'hard', T0);
    expect(c.dueAt - T0).toBeGreaterThanOrEqual(DAY_MS);
    c = fsrsScheduler.review(c, 'good', c.dueAt);
    expect(c.dueAt - c.lastReviewAt).toBeGreaterThanOrEqual(DAY_MS);
  });
});

describe('fsrs mastery', () => {
  it('is new, then learning, then mastered once stability reaches 21 days', () => {
    expect(fsrsScheduler.masteryOf(undefined)).toBe('new');
    const learning = fsrsScheduler.review(fsrsScheduler.newCard('k', T0), 'good', T0);
    expect(fsrsScheduler.masteryOf(learning)).toBe('learning');
    expect(fsrsScheduler.masteryOf({ ...learning, stability: 20.9 })).toBe('learning');
    expect(fsrsScheduler.masteryOf({ ...learning, stability: 21 })).toBe('mastered');
  });

  it('eventually masters a card that is always answered correctly on time', () => {
    let c = fsrsScheduler.newCard('k', T0);
    let now = T0;
    for (let i = 0; i < 10; i++) {
      c = fsrsScheduler.review(c, 'good', now);
      now = c.dueAt;
    }
    expect(fsrsScheduler.masteryOf(c)).toBe('mastered');
  });
});
```

## File: src/domain/fsrs.ts
```typescript
import { DAY_MS } from './scheduler';
import type { IScheduler } from './scheduler';
import type { CardProgress, Grade, Mastery } from './types';

/** FSRS-5. The 19 default weights are the published defaults; the forgetting curve is a power law. */
export interface FsrsParams {
  w: readonly number[];
  /** Target recall probability when a card comes due. */
  requestRetention: number;
  /** Stability (days) from which a position counts as mastered. */
  masteredStability: number;
}

export const DEFAULT_PARAMS: FsrsParams = {
  w: [
    0.40255, 1.18385, 3.173, 15.69105, 7.1949, 0.5345, 1.4604, 0.0046, 1.54575, 0.1192, 1.01925, 1.9395, 0.11, 0.29605,
    2.2698, 0.2315, 2.9898, 0.51655, 0.6621,
  ],
  requestRetention: 0.9,
  masteredStability: 21,
};

const DECAY = -0.5;
const FACTOR = 19 / 81;
const MIN_STABILITY = 0.01;
const MAX_STABILITY_DAYS = 36_500;

/** again/hard/good map onto FSRS ratings 1/2/3. */
const RATING: Record<Grade, 1 | 2 | 3> = { again: 1, hard: 2, good: 3 };

const clamp = (x: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, x));

function forgettingCurve(elapsedDays: number, stability: number): number {
  return Math.pow(1 + (FACTOR * elapsedDays) / stability, DECAY);
}

function intervalDays(stability: number, retention: number): number {
  return (stability / FACTOR) * (Math.pow(retention, 1 / DECAY) - 1);
}

function initialDifficulty(w: readonly number[], rating: number): number {
  return clamp(w[4] - Math.exp(w[5] * (rating - 1)) + 1, 1, 10);
}

function nextDifficulty(w: readonly number[], d: number, rating: number): number {
  const damped = d + (-w[6] * (rating - 3) * (10 - d)) / 9;
  return clamp(w[7] * initialDifficulty(w, 4) + (1 - w[7]) * damped, 1, 10);
}

function recallStability(w: readonly number[], d: number, s: number, r: number, rating: number): number {
  const hardPenalty = rating === 2 ? w[15] : 1;
  const gain = Math.exp(w[8]) * (11 - d) * Math.pow(s, -w[9]) * (Math.exp((1 - r) * w[10]) - 1) * hardPenalty;
  return s * (1 + gain);
}

function forgetStability(w: readonly number[], d: number, s: number, r: number): number {
  const next = w[11] * Math.pow(d, -w[12]) * (Math.pow(s + 1, w[13]) - 1) * Math.exp((1 - r) * w[14]);
  return Math.min(next, s);
}

function sameDayStability(w: readonly number[], s: number, rating: number): number {
  return s * Math.exp(w[17] * (rating - 3 + w[18]));
}

export function createFsrsScheduler(overrides: Partial<FsrsParams> = {}): IScheduler {
  const params: FsrsParams = { ...DEFAULT_PARAMS, ...overrides };
  const { w } = params;
  if (w.length < 19) throw new Error('FSRS needs 19 weights.');

  const newCard = (key: string, now: number): CardProgress => ({
    positionKey: key,
    stability: 0,
    difficulty: 0,
    reps: 0,
    lapses: 0,
    lastReviewAt: 0,
    dueAt: now,
  });

  const retrievability = (card: CardProgress, now: number): number => {
    if (card.reps === 0 || card.stability <= 0) return 0;
    const elapsed = Math.max(0, (now - card.lastReviewAt) / DAY_MS);
    return forgettingCurve(elapsed, card.stability);
  };

  const review = (card: CardProgress, grade: Grade, now: number): CardProgress => {
    const rating = RATING[grade];
    const lapses = card.lapses + (grade === 'again' ? 1 : 0);
    let stability: number;
    let difficulty: number;

    if (card.reps === 0) {
      stability = w[rating - 1];
      difficulty = initialDifficulty(w, rating);
    } else {
      const elapsed = Math.max(0, (now - card.lastReviewAt) / DAY_MS);
      const r = forgettingCurve(elapsed, card.stability);
      difficulty = nextDifficulty(w, card.difficulty, rating);
      if (elapsed < 1) stability = sameDayStability(w, card.stability, rating);
      else if (grade === 'again') stability = forgetStability(w, card.difficulty, card.stability, r);
      else stability = recallStability(w, card.difficulty, card.stability, r, rating);
    }
    stability = clamp(stability, MIN_STABILITY, MAX_STABILITY_DAYS);

    // A lapse is asked again straight away; otherwise wait the interval for the target retention (at least a day).
    const dueAt =
      grade === 'again'
        ? now
        : now + clamp(Math.round(intervalDays(stability, params.requestRetention)), 1, MAX_STABILITY_DAYS) * DAY_MS;

    return { ...card, stability, difficulty, reps: card.reps + 1, lapses, lastReviewAt: now, dueAt };
  };

  const masteryOf = (card: CardProgress | undefined): Mastery => {
    if (!card || card.reps === 0) return 'new';
    return card.stability >= params.masteredStability ? 'mastered' : 'learning';
  };

  return {
    id: 'fsrs-5',
    newCard,
    review,
    isDue: (card, now) => !card || card.dueAt <= now,
    masteryOf,
    retrievability,
  };
}

export const fsrsScheduler: IScheduler = createFsrsScheduler();
```

## File: src/domain/mistakes.test.ts
```typescript
import { describe, expect, it } from 'vitest';
import { fsrsScheduler as scheduler } from './fsrs';
import { addToDeck, dueMistakes, fenOf, isBestMove, mistakesFromReview, removeFromDeck } from './mistakes';
import type { MistakeItem } from './mistakes';
import type { AnalysedMove, GameReview, MoveClass } from './review';
import { DAY_MS } from './scheduler';
import { START_FEN } from './fen';

const NOW = Date.UTC(2026, 0, 10);

function analysed(over: Partial<AnalysedMove> & { cls: MoveClass }): AnalysedMove {
  return {
    ply: 1,
    san: 'a3',
    uci: 'a2a3',
    fenBefore: START_FEN,
    fenAfter: START_FEN,
    bestUci: 'e2e4',
    bestSan: 'e4',
    evalBest: { kind: 'cp', value: 30 },
    evalPlayed: { kind: 'cp', value: -200 },
    lossCp: 230,
    drop: 0.25,
    ...over,
  };
}

const review = (moves: AnalysedMove[]): GameReview => ({
  moves,
  flagged: moves.filter((m) => ['inaccuracy', 'mistake', 'blunder'].includes(m.cls)),
  counts: { best: 0, good: 0, inaccuracy: 0, mistake: 0, blunder: 0 },
});

describe('mistakesFromReview', () => {
  it('keeps mistakes and blunders, not inaccuracies, and records the position and the better move', () => {
    const items = mistakesFromReview(
      review([analysed({ cls: 'blunder' }), analysed({ cls: 'inaccuracy', ply: 3 }), analysed({ cls: 'mistake', ply: 5, fenBefore: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1' })]),
      NOW,
    );
    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({ key: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -', side: 'w', bestUci: 'e2e4', bestSan: 'e4', playedSan: 'a3', cls: 'blunder', addedAt: NOW });
    expect(items[1].side).toBe('b');
  });

  it('skips a mistake that has no known best move', () => {
    expect(mistakesFromReview(review([analysed({ cls: 'mistake', bestUci: null, bestSan: null })]), NOW)).toEqual([]);
  });

  it('turns an item back into a full FEN the board can load', () => {
    const [item] = mistakesFromReview(review([analysed({ cls: 'blunder' })]), NOW);
    expect(fenOf(item)).toBe(`${item.key} 0 1`);
  });
});

describe('deck', () => {
  const item = (over: Partial<MistakeItem> = {}): MistakeItem => ({
    key: 'k1',
    side: 'w',
    bestUci: 'e2e4',
    bestSan: 'e4',
    playedSan: 'a3',
    lossCp: 200,
    cls: 'mistake',
    addedAt: NOW,
    ...over,
  });

  it('adds new positions and merges repeats, keeping when it was first added but the newest advice', () => {
    const deck = addToDeck({}, [item(), item({ key: 'k2' })]);
    expect(Object.keys(deck).sort()).toEqual(['k1', 'k2']);
    const merged = addToDeck(deck, [item({ bestUci: 'd2d4', bestSan: 'd4', addedAt: NOW + 5 })]);
    expect(merged.k1).toMatchObject({ bestUci: 'd2d4', addedAt: NOW });
    expect(deck.k1.bestUci).toBe('e2e4'); // the original deck is untouched
  });

  it('removes an item without touching the original', () => {
    const deck = addToDeck({}, [item()]);
    expect(removeFromDeck(deck, 'k1')).toEqual({});
    expect(Object.keys(deck)).toEqual(['k1']);
  });

  it('lists what is due: new items now, scheduled ones when their date comes, oldest first', () => {
    const deck = addToDeck({}, [item({ key: 'a', addedAt: NOW - 3 }), item({ key: 'b', addedAt: NOW - 5 }), item({ key: 'c' })]);
    const reviewed = scheduler.review(scheduler.newCard('c', NOW - DAY_MS), 'good', NOW - DAY_MS);
    const cards = { c: { ...reviewed, dueAt: NOW + DAY_MS } };
    expect(dueMistakes(deck, cards, NOW, scheduler).map((i) => i.key)).toEqual(['b', 'a']);
    expect(dueMistakes(deck, cards, NOW + 2 * DAY_MS, scheduler).map((i) => i.key)).toEqual(['b', 'a', 'c']);
  });

  it('can be limited to a set of positions (just this game\'s mistakes)', () => {
    const deck = addToDeck({}, [item({ key: 'a' }), item({ key: 'b' })]);
    expect(dueMistakes(deck, {}, NOW, scheduler, new Set(['b'])).map((i) => i.key)).toEqual(['b']);
  });

  it('accepts only the engine\'s move', () => {
    expect(isBestMove(item(), 'e2e4')).toBe(true);
    expect(isBestMove(item(), 'd2d4')).toBe(false);
  });
});
```

## File: src/domain/mistakes.ts
```typescript
import { fullFenFromKey, sideToMove, toPositionKey } from './fen';
import type { AnalysedMove, GameReview, MoveClass } from './review';
import type { IScheduler } from './scheduler';
import type { CardMap, PositionKey, Side } from './types';

/** A position where you went wrong in a sparring game, and what the engine wanted instead. */
export interface MistakeItem {
  key: PositionKey;
  side: Side;
  bestUci: string;
  bestSan: string;
  /** The move you played last time it went wrong. */
  playedSan: string;
  lossCp: number;
  cls: MoveClass;
  addedAt: number;
}

export type MistakeDeck = Record<PositionKey, MistakeItem>;

/** Classes worth drilling. Inaccuracies are shown in the review but do not clutter the deck. */
const DRILLABLE: readonly MoveClass[] = ['mistake', 'blunder'];

export function fenOf(item: MistakeItem): string {
  return fullFenFromKey(item.key);
}

/** The drillable mistakes in a review, as deck items. */
export function mistakesFromReview(review: GameReview, now: number): MistakeItem[] {
  const items: MistakeItem[] = [];
  for (const m of review.flagged) {
    const item = toItem(m, now);
    if (item) items.push(item);
  }
  return items;
}

function toItem(m: AnalysedMove, now: number): MistakeItem | null {
  if (!DRILLABLE.includes(m.cls) || !m.bestUci || !m.bestSan) return null;
  const key = toPositionKey(m.fenBefore);
  return {
    key,
    side: sideToMove(key),
    bestUci: m.bestUci,
    bestSan: m.bestSan,
    playedSan: m.san,
    lossCp: m.lossCp,
    cls: m.cls,
    addedAt: now,
  };
}

/**
 * Add items to the deck. A position already in the deck keeps its original `addedAt` but takes the newest
 * best move and mistake, so a later, deeper review corrects it.
 */
export function addToDeck(deck: MistakeDeck, items: readonly MistakeItem[]): MistakeDeck {
  const next: MistakeDeck = { ...deck };
  for (const item of items) {
    const old = next[item.key];
    next[item.key] = old ? { ...item, addedAt: old.addedAt } : item;
  }
  return next;
}

export function removeFromDeck(deck: MistakeDeck, key: PositionKey): MistakeDeck {
  const { [key]: _gone, ...rest } = deck;
  return rest;
}

/** Items due for review, the longest-waiting first (new items by when they were added). */
export function dueMistakes(
  deck: MistakeDeck,
  cards: CardMap,
  now: number,
  scheduler: IScheduler,
  only?: ReadonlySet<PositionKey>,
): MistakeItem[] {
  return Object.values(deck)
    .filter((item) => (!only || only.has(item.key)) && scheduler.isDue(cards[item.key], now))
    .sort((a, b) => (cards[a.key]?.dueAt ?? a.addedAt) - (cards[b.key]?.dueAt ?? b.addedAt) || a.key.localeCompare(b.key));
}

export function isBestMove(item: MistakeItem, uci: string): boolean {
  return item.bestUci === uci;
}
```

## File: src/domain/moves.test.ts
```typescript
import { describe, expect, it } from 'vitest';
import { toPositionKey } from './fen';
import { applySan, applyUci, resolveUserMove } from './moves';

const key = (fen: string) => toPositionKey(fen);
const CASTLE_BOTH = key('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');

describe('castling', () => {
  it('stores white castling as e1g1 / e1c1', () => {
    expect(applySan(CASTLE_BOTH, 'O-O')?.uci).toBe('e1g1');
    expect(applySan(CASTLE_BOTH, 'O-O-O')?.uci).toBe('e1c1');
  });

  it('stores black castling as e8g8 / e8c8', () => {
    const k = key('r3k2r/8/8/8/8/8/8/R3K2R b KQkq - 0 1');
    expect(applySan(k, 'O-O')?.uci).toBe('e8g8');
    expect(applySan(k, 'O-O-O')?.uci).toBe('e8c8');
  });

  it('drops that side\'s castling rights afterwards', () => {
    expect(applySan(CASTLE_BOTH, 'O-O')?.nextFen).toBe('r3k2r/8/8/8/8/8/8/R4RK1 b kq -');
    expect(applySan(CASTLE_BOTH, 'O-O-O')?.nextFen).toBe('r3k2r/8/8/8/8/8/8/2KR3R b kq -');
  });

  it('is rejected when the rights are gone', () => {
    expect(applySan(key('r3k2r/8/8/8/8/8/8/R3K2R w kq - 0 1'), 'O-O')).toBeNull();
  });

  it('is rejected while in check', () => {
    expect(applySan(key('r3k2r/8/8/8/8/8/4r3/R3K2R w KQkq - 0 1'), 'O-O')).toBeNull();
  });

  it('is rejected when the king passes through an attacked square, but the other side still works', () => {
    const k = key('4kr2/8/8/8/8/8/8/R3K2R w KQ - 0 1');
    expect(applySan(k, 'O-O')).toBeNull();
    expect(applySan(k, 'O-O-O')?.uci).toBe('e1c1');
  });

  it('is rejected when a piece is in the way', () => {
    expect(applySan(key('r3k2r/8/8/8/8/8/8/RN2K2R w KQkq - 0 1'), 'O-O-O')).toBeNull();
  });

  it('accepts a king dropped on its own rook as castling', () => {
    expect(resolveUserMove(CASTLE_BOTH, 'e1', 'h1')?.uci).toBe('e1g1');
    expect(resolveUserMove(CASTLE_BOTH, 'e1', 'a1')?.uci).toBe('e1c1');
  });

  it('accepts the normal two-square king move', () => {
    expect(resolveUserMove(CASTLE_BOTH, 'e1', 'g1')?.san).toBe('O-O');
  });

  it('does not treat a king-on-rook drop as castling when castling is illegal', () => {
    expect(resolveUserMove(key('r3k2r/8/8/8/8/8/8/R3K2R w kq - 0 1'), 'e1', 'h1')).toBeNull();
  });
});

describe('en passant', () => {
  const afterD5 = (() => {
    let k = toPositionKey('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
    for (const san of ['e4', 'a6', 'e5', 'd5']) k = applySan(k, san)!.nextFen;
    return k;
  })();

  it('keeps the ep square in the key when a capture is available', () => {
    expect(afterD5.split(' ')[3]).toBe('d6');
  });

  it('allows exd6 immediately and removes the captured pawn', () => {
    const m = applySan(afterD5, 'exd6');
    expect(m?.uci).toBe('e5d6');
    expect(m?.nextFen.split(' ')[0]).toBe('rnbqkbnr/1pp1pppp/p2P4/8/8/8/PPPP1PPP/RNBQKBNR');
  });

  it('resolves the diagonal pawn move as en passant from the board', () => {
    expect(resolveUserMove(afterD5, 'e5', 'd6')?.san).toBe('exd6');
  });

  it('rejects exd6 one move too late', () => {
    const later = applySan(applySan(afterD5, 'h3')!.nextFen, 'h6')!.nextFen;
    expect(applySan(later, 'exd6')).toBeNull();
    expect(later.split(' ')[3]).toBe('-');
  });

  it('merges positions that differ only by an unusable ep square', () => {
    const viaE4 = applySan(toPositionKey('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'), 'e4')!.nextFen;
    const raw = toPositionKey('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1');
    expect(raw).toBe(viaE4);
  });
});

describe('promotion', () => {
  const PROMO = key('3k4/4P3/8/8/8/8/8/4K3 w - - 0 1');

  it('stores promotions with the piece letter', () => {
    expect(applySan(PROMO, 'e8=Q+')?.uci).toBe('e7e8q');
    expect(applySan(PROMO, 'e8=N')?.uci).toBe('e7e8n');
  });

  it('keeps under-promotions distinct from queening', () => {
    expect(applySan(PROMO, 'e8=R+')?.uci).not.toBe(applySan(PROMO, 'e8=Q+')?.uci);
  });

  it('handles capture promotions', () => {
    const k = key('3rk3/4P3/8/8/8/8/8/4K3 w - - 0 1');
    expect(applySan(k, 'exd8=N')?.uci).toBe('e7d8n');
  });

  it('needs a piece choice from the board unless the repertoire decides', () => {
    expect(resolveUserMove(PROMO, 'e7', 'e8')).toBeNull();
    expect(resolveUserMove(PROMO, 'e7', 'e8', { promotion: 'n' })?.uci).toBe('e7e8n');
    expect(resolveUserMove(PROMO, 'e7', 'e8', { repertoireUcis: ['e7e8q'] })?.uci).toBe('e7e8q');
    expect(resolveUserMove(PROMO, 'e7', 'e8', { repertoireUcis: ['e7e8q', 'e7e8n'] })).toBeNull();
  });

  it('applies UCI promotions', () => {
    expect(applyUci(PROMO, 'e7e8q')?.san).toMatch(/^e8=Q/);
  });
});

describe('legality', () => {
  const start = toPositionKey('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');

  it('rejects illegal drops', () => {
    expect(resolveUserMove(start, 'e2', 'e5')).toBeNull();
    expect(resolveUserMove(start, 'e7', 'e5')).toBeNull();
    expect(resolveUserMove(start, 'a1', 'a5')).toBeNull();
    expect(resolveUserMove(start, 'e4', 'e5')).toBeNull();
  });

  it('rejects moves that leave the king in check', () => {
    const pinned = key('4k3/8/8/8/8/8/4r3/4K2R w - - 0 1');
    expect(resolveUserMove(pinned, 'h1', 'h5')).toBeNull();
  });

  it('rejects malformed UCI', () => {
    expect(applyUci(start, 'e2e9')).toBeNull();
    expect(applyUci(start, 'zz')).toBeNull();
  });

  it('rejects ambiguous SAN', () => {
    expect(applySan(key('4k3/8/8/8/8/5N2/8/1N2K3 w - - 0 1'), 'Nd2')).toBeNull();
    expect(applySan(key('4k3/8/8/8/8/5N2/8/1N2K3 w - - 0 1'), 'Nbd2')?.uci).toBe('b1d2');
  });
});
```

## File: src/domain/moves.ts
```typescript
import type { Move, PieceSymbol, Square } from 'chess.js';
import { chessFromKey, toPositionKey } from './fen';
import type { PositionKey } from './types';

export type PromotionPiece = Extract<PieceSymbol, 'q' | 'r' | 'b' | 'n'>;

export interface ResolvedMove {
  san: string;
  uci: string;
  from: Square;
  to: Square;
  nextFen: PositionKey;
}

export interface ResolveOptions {
  promotion?: PromotionPiece;
  /** Repertoire moves at this position; used to pick a promotion piece when none was given. */
  repertoireUcis?: readonly string[];
}

function toResolved(key: PositionKey, move: Move): ResolvedMove {
  const chess = chessFromKey(key);
  chess.move(move.san);
  return { san: move.san, uci: move.lan, from: move.from, to: move.to, nextFen: toPositionKey(chess.fen()) };
}

/** A king dropped on its own rook means castling on that side. */
function castlingByRookDrop(key: PositionKey, from: string, to: string, legal: Move[]): Move | undefined {
  const chess = chessFromKey(key);
  const king = chess.get(from as Square);
  const rook = chess.get(to as Square);
  if (!king || !rook || king.type !== 'k' || rook.type !== 'r' || king.color !== rook.color) return undefined;
  const flag = to.charCodeAt(0) > from.charCodeAt(0) ? 'k' : 'q';
  return legal.find((m) => m.from === from && m.flags.includes(flag));
}

/**
 * Turn a board gesture (from → to) into a legal move, or null.
 * chess.js decides legality; this only maps the gesture onto its move list.
 */
export function resolveUserMove(
  key: PositionKey,
  from: string,
  to: string,
  options: ResolveOptions = {},
): ResolvedMove | null {
  let legal: Move[];
  try {
    legal = chessFromKey(key).moves({ verbose: true });
  } catch {
    return null;
  }
  const direct = legal.filter((m) => m.from === from && m.to === to);
  if (direct.length === 0) {
    const castle = castlingByRookDrop(key, from, to, legal);
    return castle ? toResolved(key, castle) : null;
  }
  if (direct.length === 1) return toResolved(key, direct[0]);

  // Several moves share from/to: a promotion. Pick by piece, or by the repertoire if it is unambiguous.
  if (options.promotion) {
    const chosen = direct.find((m) => m.promotion === options.promotion);
    return chosen ? toResolved(key, chosen) : null;
  }
  const inRepertoire = direct.filter((m) => options.repertoireUcis?.includes(m.lan));
  return inRepertoire.length === 1 ? toResolved(key, inRepertoire[0]) : null;
}

/** Apply a SAN move (strict: ambiguous or over-disambiguated SAN is rejected); null if illegal. */
const SAN_CACHE_LIMIT = 20000;
const sanCache = new Map<string, ResolvedMove | null>();

/** Memoised: big PGN files replay the same opening prefixes over and over. */
export function applySan(key: PositionKey, san: string): ResolvedMove | null {
  const cacheKey = `${key}|${san}`;
  const hit = sanCache.get(cacheKey);
  if (hit !== undefined) return hit;
  const result = applySanUncached(key, san);
  if (sanCache.size >= SAN_CACHE_LIMIT) sanCache.clear();
  sanCache.set(cacheKey, result);
  return result;
}

function applySanUncached(key: PositionKey, san: string): ResolvedMove | null {
  try {
    const chess = chessFromKey(key);
    const m = chess.move(san, { strict: true });
    return { san: m.san, uci: m.lan, from: m.from, to: m.to, nextFen: toPositionKey(chess.fen()) };
  } catch {
    return null;
  }
}

/** Apply a UCI move such as e2e4 or e7e8q; null if illegal. */
export function applyUci(key: PositionKey, uci: string): ResolvedMove | null {
  if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci)) return null;
  try {
    const chess = chessFromKey(key);
    const m = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
    return { san: m.san, uci: m.lan, from: m.from, to: m.to, nextFen: toPositionKey(chess.fen()) };
  } catch {
    return null;
  }
}

export function uciSquares(uci: string): { from: Square; to: Square } {
  return { from: uci.slice(0, 2) as Square, to: uci.slice(2, 4) as Square };
}
```

## File: src/domain/outline.test.ts
```typescript
import { describe, expect, it } from 'vitest';
import { fsrsScheduler as scheduler } from './fsrs';
import { buildOutline, cardStatus } from './outline';
import type { OutlineRow } from './outline';
import { parsePgn } from './pgn';
import { userPositions } from './repertoire';
import { DAY_MS } from './scheduler';
import type { CardMap, Repertoire, Side } from './types';

const NOW = Date.UTC(2026, 0, 10, 9);

function rep(pgn: string, side: Side = 'w'): Repertoire {
  const r = parsePgn(pgn, side, 'T');
  if (!r.ok) throw new Error(r.error.message);
  return r.value;
}

const reviewed = (key: string) => scheduler.review(scheduler.newCard(key, NOW - 30 * DAY_MS), 'good', NOW - 30 * DAY_MS);
const sans = (rows: OutlineRow[]) => rows.map((r) => r.san);

describe('buildOutline layout', () => {
  const r = rep('1. e4 e5 (1... c5 2. Nf3) 2. Nf3 Nc6 *');

  it('lists moves depth-first in authored order with their depth', () => {
    const rows = buildOutline(r, {}, scheduler, NOW);
    expect(sans(rows)).toEqual(['e4', 'e5', 'Nf3', 'Nc6', 'c5', 'Nf3']);
    expect(rows.map((x) => x.depth)).toEqual([0, 1, 2, 3, 1, 2]);
  });

  it('labels white moves "1." and black moves "1..."', () => {
    const rows = buildOutline(r, {}, scheduler, NOW);
    expect(rows.map((x) => x.label)).toEqual(['1.', '1...', '2.', '2...', '1...', '2.']);
  });

  it('numbers moves from a black-to-move start position', () => {
    const b = rep('[FEN "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1"]\n\n1... e5 2. Nf3 *', 'b');
    expect(buildOutline(b, {}, scheduler, NOW).map((x) => x.label)).toEqual(['1...', '2.']);
  });

  it('gives each row the path of moves that reaches it', () => {
    for (const row of buildOutline(r, {}, scheduler, NOW)) {
      expect(row.path).toHaveLength(row.depth + 1);
      expect(row.path[row.path.length - 1].nextFen).toBe(row.node.nextFen);
    }
  });

  it('is empty for a repertoire with no moves reachable', () => {
    expect(buildOutline({ ...r, movesByFen: {} }, {}, scheduler, NOW)).toEqual([]);
  });
});

describe('cardStatus', () => {
  it('is new without a card or reviews, due once past dueAt, otherwise learning or mastered', () => {
    expect(cardStatus(undefined, scheduler, NOW)).toBe('new');
    expect(cardStatus(scheduler.newCard('k', NOW), scheduler, NOW)).toBe('new');
    const learning = { ...reviewed('k'), dueAt: NOW + DAY_MS };
    expect(cardStatus(learning, scheduler, NOW)).toBe('learning');
    expect(cardStatus({ ...learning, dueAt: NOW }, scheduler, NOW)).toBe('due');
    expect(cardStatus({ ...learning, stability: 30 }, scheduler, NOW)).toBe('mastered');
    expect(cardStatus({ ...learning, stability: 30, dueAt: NOW - 1 }, scheduler, NOW)).toBe('due');
  });
});

describe('buildOutline colour coding', () => {
  const r = rep('1. e4 e5 2. Nf3 Nc6 3. Bb5 *');
  const [k1, k2, k3] = userPositions(r);

  it('colours only the user\'s moves, by the card of the position they answer', () => {
    const cards: CardMap = {
      [k1]: { ...reviewed(k1), stability: 40, dueAt: NOW + 20 * DAY_MS },
      [k2]: { ...reviewed(k2), dueAt: NOW + 2 * DAY_MS },
      [k3]: { ...reviewed(k3), dueAt: NOW - DAY_MS },
    };
    const rows = buildOutline(r, cards, scheduler, NOW);
    expect(rows.map((x) => x.status)).toEqual(['mastered', null, 'learning', null, 'due']);
  });

  it('shows every user move as new when nothing has been reviewed', () => {
    expect(buildOutline(r, {}, scheduler, NOW).map((x) => x.status)).toEqual(['new', null, 'new', null, 'new']);
  });
});

describe('transposition detection', () => {
  const T = rep('1. Nf3 d5 2. d4 *\n\n1. d4 d5 2. Nf3 *');

  it('flags both move orders that reach the same normalized position', () => {
    const rows = buildOutline(T, {}, scheduler, NOW);
    const arrivals = rows.filter((x) => x.transposition);
    expect(arrivals.map((x) => x.san).sort()).toEqual(['Nf3', 'd4']);
    expect(arrivals.every((x) => x.depth === 2)).toBe(true);
  });

  it('expands the position once and marks the later arrival as repeated, pointing at the other order', () => {
    const rows = buildOutline(T, {}, scheduler, NOW);
    const [first, second] = rows.filter((x) => x.transposition);
    expect(first.repeated).toBe(false);
    expect(second.repeated).toBe(true);
    expect(first.transposition?.alsoVia).toContain('d4');
    expect(second.transposition?.alsoVia).toContain('Nf3');
    expect(second.transposition?.alsoVia).toBe('1. Nf3 d5 2. d4');
  });

  it('does not flag lines that merely share a move or a prefix', () => {
    const rows = buildOutline(rep('1. e4 e5 2. Nf3 Nc6 (2... Nf6) *'), {}, scheduler, NOW);
    expect(rows.some((x) => x.transposition)).toBe(false);
    expect(rows.some((x) => x.repeated)).toBe(false);
  });

  it('survives a position that loops back on itself', () => {
    const loop = rep('1. Nf3 Nf6 2. Ng1 Ng8 3. Nf3 *');
    const rows = buildOutline(loop, {}, scheduler, NOW);
    expect(rows.length).toBeLessThan(10);
    const last = rows[rows.length - 1];
    expect(last.san).toBe('Ng8');
    expect(last.repeated).toBe(true);
    expect(last.transposition?.alsoVia).toBe('the start position');
  });

  it('keeps unique row ids', () => {
    const rows = buildOutline(T, {}, scheduler, NOW);
    expect(new Set(rows.map((x) => x.id)).size).toBe(rows.length);
  });
});

describe('built-in repertoires', () => {
  it('lists every move once per first arrival and finds the English transposition', async () => {
    const { loadBuiltinRepertoires } = await import('./builtins');
    for (const r of loadBuiltinRepertoires()) {
      const rows = buildOutline(r, {}, scheduler, NOW);
      expect(rows.length).toBeGreaterThan(10);
      expect(new Set(rows.map((x) => x.id)).size).toBe(rows.length);
    }
    const english = loadBuiltinRepertoires().find((r) => r.id === 'english-white')!;
    expect(buildOutline(english, {}, scheduler, NOW).some((x) => x.transposition)).toBe(true);
  });
});
```

## File: src/domain/outline.ts
```typescript
import { sideToMove } from './fen';
import { movesAt } from './repertoire';
import type { IScheduler } from './scheduler';
import type { CardMap, CardProgress, PositionKey, Repertoire, RepertoireNode } from './types';

export type NodeStatus = 'new' | 'learning' | 'due' | 'mastered';

export interface Transposition {
  /** The other move order that reaches the same position, e.g. "1. Nf3 d5 2. d4". */
  alsoVia: string;
}

/** One move in the outline. Rows are listed depth-first, so `depth` alone gives the indentation. */
export interface OutlineRow {
  id: string;
  depth: number;
  /** "12." for a White move, "12..." for a Black move. */
  label: string;
  san: string;
  node: RepertoireNode;
  /** The moves from the start position that lead here; selecting a row replays this path. */
  path: readonly RepertoireNode[];
  /** Colour of the user's decision this move answers; null for the opponent's moves, which have no card. */
  status: NodeStatus | null;
  /** Set when a different move order reaches this same position. */
  transposition: Transposition | null;
  /** The resulting position was already expanded earlier, so this row has no children beneath it. */
  repeated: boolean;
}

export function cardStatus(card: CardProgress | undefined, scheduler: IScheduler, now: number): NodeStatus {
  const mastery = scheduler.masteryOf(card);
  if (mastery === 'new') return 'new';
  if (scheduler.isDue(card, now)) return 'due';
  return mastery === 'mastered' ? 'mastered' : 'learning';
}

function ply(startBlack: boolean, depth: number): { number: number; white: boolean } {
  const offset = depth + (startBlack ? 1 : 0);
  return { number: Math.floor(offset / 2) + 1, white: offset % 2 === 0 };
}

export function pathText(path: readonly RepertoireNode[], startBlack: boolean): string {
  return path
    .map((n, i) => {
      const p = ply(startBlack, i);
      if (p.white) return `${p.number}. ${n.san}`;
      return i === 0 ? `${p.number}... ${n.san}` : n.san;
    })
    .join(' ');
}

/**
 * Flatten the repertoire graph into an outline for display.
 * A position reached by several move orders is expanded once (at its first arrival); every arrival
 * is marked as a transposition, and later ones are `repeated` so the outline stays finite even with loops.
 */
export function buildOutline(rep: Repertoire, cards: CardMap, scheduler: IScheduler, now: number): OutlineRow[] {
  const startBlack = sideToMove(rep.startFen) === 'b';
  const rows: OutlineRow[] = [];
  const arrivals = new Map<PositionKey, OutlineRow[]>();
  const expanded = new Set<PositionKey>([rep.startFen]);

  const stack: { path: readonly RepertoireNode[] }[] = [];
  const push = (from: PositionKey, parent: readonly RepertoireNode[]) => {
    const moves = movesAt(rep, from);
    for (let i = moves.length - 1; i >= 0; i--) stack.push({ path: [...parent, moves[i]] });
  };
  push(rep.startFen, []);

  while (stack.length > 0) {
    const { path } = stack.pop()!;
    const node = path[path.length - 1];
    const depth = path.length - 1;
    const p = ply(startBlack, depth);
    const userMove = sideToMove(node.fen) === rep.side;
    const repeated = expanded.has(node.nextFen);
    const row: OutlineRow = {
      id: path.map((n) => n.uci).join(' '),
      depth,
      label: p.white ? `${p.number}.` : `${p.number}...`,
      san: node.san,
      node,
      path,
      status: userMove ? cardStatus(cards[node.fen], scheduler, now) : null,
      transposition: null,
      repeated,
    };
    rows.push(row);
    const seen = arrivals.get(node.nextFen);
    if (seen) seen.push(row);
    else arrivals.set(node.nextFen, [row]);
    if (!repeated) {
      expanded.add(node.nextFen);
      push(node.nextFen, path);
    }
  }

  for (const [position, group] of arrivals) {
    if (position === rep.startFen) {
      for (const row of group) row.transposition = { alsoVia: 'the start position' };
      continue;
    }
    if (group.length < 2) continue;
    for (const row of group) {
      const other = group.find((g) => g !== row)!;
      row.transposition = { alsoVia: pathText(other.path, startBlack) };
    }
  }
  return rows;
}
```

## File: src/domain/pgn.test.ts
```typescript
import { describe, expect, it } from 'vitest';
import { chessFromKey, toPositionKey, START_KEY } from './fen';
import { applySan } from './moves';
import { parsePgn, tokenizePgn } from './pgn';
import { movesAt } from './repertoire';

function parseOk(pgn: string, side: 'w' | 'b' = 'w') {
  const r = parsePgn(pgn, side, 'Test');
  if (!r.ok) throw new Error(`${r.error.kind}: ${r.error.message}`);
  return r.value;
}

function parseErr(pgn: string) {
  const r = parsePgn(pgn, 'w', 'Test');
  if (r.ok) throw new Error('expected a parse error');
  return r.error;
}

function play(sans: string[], from = START_KEY) {
  let k = from;
  for (const s of sans) k = applySan(k, s)!.nextFen;
  return k;
}

describe('tokenizePgn', () => {
  it('splits parens that touch moves and drops move numbers, NAGs and results', () => {
    const r = tokenizePgn('1. e4 e5 $1 (1... c5!? 2. Nf3) 2. Nf3 1-0');
    expect(r.ok && r.value.map((t) => (t.type === 'move' ? t.text : t.type))).toEqual([
      'e4', 'e5', 'open', 'c5', 'Nf3', 'close', 'Nf3', 'result',
    ]);
  });

  it('reads "1.e4" without a space and skips ";" comments', () => {
    const r = tokenizePgn('1.e4 ; rest of line\n1...e5');
    expect(r.ok && r.value.filter((t) => t.type === 'move')).toHaveLength(2);
  });
});

describe('parsePgn', () => {
  it('builds a simple main line', () => {
    const rep = parseOk('1. e4 e5 2. Nf3 Nc6');
    expect(rep.side).toBe('w');
    expect(rep.startFen).toBe(START_KEY);
    expect(Object.keys(rep.movesByFen)).toHaveLength(4);
    expect(movesAt(rep, START_KEY)[0]).toMatchObject({ san: 'e4', uci: 'e2e4' });
  });

  it('stores each node with a consistent nextFen', () => {
    const rep = parseOk('1. e4 e5 2. Nf3');
    for (const nodes of Object.values(rep.movesByFen)) {
      for (const n of nodes) expect(applySan(n.fen, n.san)?.nextFen).toBe(n.nextFen);
    }
  });

  it('handles nested variations to depth three', () => {
    const rep = parseOk('1. e4 e5 (1... c5 2. Nf3 (2. Nc3 Nc6 (2... d6)) 2... d6) 2. Nf3');
    const afterE4 = play(['e4']);
    expect(movesAt(rep, afterE4).map((n) => n.san).sort()).toEqual(['c5', 'e5']);
    const afterC5 = play(['e4', 'c5']);
    expect(movesAt(rep, afterC5).map((n) => n.san).sort()).toEqual(['Nc3', 'Nf3']);
    const afterNc3 = play(['e4', 'c5', 'Nc3']);
    expect(movesAt(rep, afterNc3).map((n) => n.san).sort()).toEqual(['Nc6', 'd6']);
  });

  it('allows several sibling variations on one move', () => {
    const rep = parseOk('1. e4 e5 (1... c5) (1... e6) (1... c6) 2. Nf3');
    expect(movesAt(rep, play(['e4']))).toHaveLength(4);
  });

  it('continues the main line after a variation', () => {
    const rep = parseOk('1. e4 e5 (1... c5) 2. Nf3 Nc6');
    expect(movesAt(rep, play(['e4', 'e5']))[0].san).toBe('Nf3');
    expect(movesAt(rep, play(['e4', 'e5', 'Nf3']))[0].san).toBe('Nc6');
  });

  it('attaches comments to the move they follow, including inside variations', () => {
    const rep = parseOk('1. e4 {King pawn.} e5 (1... c5 {The Sicilian.}) 2. Nf3');
    expect(movesAt(rep, START_KEY)[0].comment).toBe('King pawn.');
    expect(movesAt(rep, play(['e4'])).find((n) => n.san === 'c5')?.comment).toBe('The Sicilian.');
    expect(movesAt(rep, play(['e4'])).find((n) => n.san === 'e5')?.comment).toBeUndefined();
  });

  it('merges comments for a move reached twice', () => {
    const rep = parseOk('1. e4 {A.} e5 (1... c5) 2. Nf3 *\n\n1. e4 {B.} e5');
    expect(movesAt(rep, START_KEY)).toHaveLength(1);
    expect(movesAt(rep, START_KEY)[0].comment).toBe('A. B.');
  });

  it('ignores annotation glyphs, NAGs, check marks and move numbers', () => {
    const rep = parseOk('1.e4! e5?! $2 2.Nf3 Nc6 3.Bb5+ a6 4.Ba4 1/2-1/2');
    expect(Object.keys(rep.movesByFen)).toHaveLength(7);
  });

  it('accepts zeros for castling', () => {
    const rep = parseOk('[FEN "r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1"]\n1. 0-0 0-0-0');
    expect(movesAt(rep, rep.startFen)[0]).toMatchObject({ san: 'O-O', uci: 'e1g1' });
    expect(movesAt(rep, play(['O-O'], rep.startFen))[0]).toMatchObject({ san: 'O-O-O', uci: 'e8c8' });
  });

  it('plays castling in a real opening line', () => {
    const rep = parseOk('1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. O-O Nf6 5. d3 O-O');
    const k = play(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5']);
    expect(movesAt(rep, k)[0].uci).toBe('e1g1');
  });

  it('plays en passant inside a line and refuses it when late', () => {
    const rep = parseOk('1. e4 a6 2. e5 d5 3. exd6');
    expect(movesAt(rep, play(['e4', 'a6', 'e5', 'd5']))[0].uci).toBe('e5d6');
    expect(parseErr('1. e4 a6 2. e5 d5 3. h3 h6 4. exd6').kind).toBe('illegal-move');
  });

  it('plays promotions and under-promotions', () => {
    const rep = parseOk('[FEN "3k4/4P3/8/8/8/8/8/4K3 w - - 0 1"]\n1. e8=Q+ (1. e8=N)');
    expect(movesAt(rep, rep.startFen).map((n) => n.uci).sort()).toEqual(['e7e8n', 'e7e8q']);
  });

  it('merges transpositions into one position key', () => {
    const rep = parseOk('1. e4 (1. Nf3 Nf6 2. e4) 1... Nf6 2. Nf3 d5');
    const meet = play(['e4', 'Nf6', 'Nf3']);
    expect(meet).toBe(play(['Nf3', 'Nf6', 'e4']));
    expect(movesAt(rep, meet).map((n) => n.san)).toEqual(['d5']);
  });

  it('honours a FEN header and games sharing it', () => {
    const fen = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1';
    const rep = parseOk(`[FEN "${fen}"]\n1... e5`);
    expect(rep.startFen).toBe(toPositionKey(fen));
    expect(chessFromKey(rep.startFen).turn()).toBe('b');
  });

  it('restarts at the start position after a result, even without headers', () => {
    const rep = parseOk('1. e4 e5 1-0 1. d4 d5 0-1');
    expect(movesAt(rep, START_KEY).map((n) => n.san).sort()).toEqual(['d4', 'e4']);
  });

  it('reads several games, each from the start position', () => {
    const rep = parseOk('[Event "A"]\n\n1. e4 e5 1-0\n\n[Event "B"]\n\n1. d4 d5 0-1');
    expect(movesAt(rep, START_KEY).map((n) => n.san).sort()).toEqual(['d4', 'e4']);
  });
});

describe('parsePgn errors', () => {
  it('rejects empty input and move-less PGN', () => {
    expect(parseErr('').kind).toBe('empty');
    expect(parseErr('[Event "x"]\n\n*').kind).toBe('empty');
  });

  it('reports an illegal move with its ply and token', () => {
    const e = parseErr('1. e4 e5 2. Ke3');
    expect(e).toMatchObject({ kind: 'illegal-move', token: 'Ke3', ply: 3 });
  });

  it('rejects a move for the wrong side', () => {
    expect(parseErr('1. e4 e4').kind).toBe('illegal-move');
  });

  it('rejects moves that ignore check or walk into it', () => {
    expect(parseErr('[FEN "4k3/8/8/8/8/8/4r3/4K2R w - - 0 1"]\n1. Rh5').kind).toBe('illegal-move');
    expect(parseErr('[FEN "4k3/8/8/8/8/8/3r4/4K3 w - - 0 1"]\n1. Kd1').kind).toBe('illegal-move');
  });

  it('rejects a variation left open at the end of a game', () => {
    expect(parseErr('1. e4 e5 (1... c5 *').kind).toBe('unbalanced-parens');
  });

  it('rejects ambiguous SAN', () => {
    expect(parseErr('[FEN "4k3/8/8/8/8/5N2/8/1N2K3 w - - 0 1"]\n1. Nd2').kind).toBe('illegal-move');
  });

  it('rejects unbalanced parentheses', () => {
    expect(parseErr('1. e4 e5 (1... c5').kind).toBe('unbalanced-parens');
    expect(parseErr('1. e4 e5) 2. Nf3').kind).toBe('unbalanced-parens');
  });

  it('rejects a variation with no move before it', () => {
    expect(parseErr('(1. e4) 1. d4').kind).toBe('variation-without-move');
  });

  it('rejects an unterminated comment', () => {
    expect(parseErr('1. e4 {oops e5').kind).toBe('unterminated-comment');
  });

  it('rejects a bad FEN header', () => {
    expect(parseErr('[FEN "nonsense"]\n1. e4').kind).toBe('invalid-fen');
  });

  it('rejects castling from the zero spelling when it is illegal', () => {
    expect(parseErr('1. 0-0').kind).toBe('illegal-move');
  });
});

describe('lichess study comments', () => {
  const study = `[Event "Study: Chapter 1"]
[ChapterName "Ruy"]

{ Intro to the chapter. } 1. e4 { [%clk 0:03:00] King's pawn. [%cal Ge2e4] } e5 { [%eval 0.3] } 2. Nf3 (2. Bc4 { [%csl Gf7] Bishop's Opening. }) 2... Nc6 *`;

  it('keeps prose and strips [%...] commands', () => {
    const r = parsePgn(study, 'w', 'study');
    if (!r.ok) throw new Error(r.error.message);
    const e4 = r.value.movesByFen[r.value.startFen]?.[0];
    expect(e4?.comment).toBe("Intro to the chapter. King's pawn.");
    const all = Object.values(r.value.movesByFen).flat();
    expect(all.find((n) => n.san === 'e5')?.comment).toBeUndefined();
    expect(all.find((n) => n.san === 'Bc4')?.comment).toBe("Bishop's Opening.");
  });

  it('attaches a comment placed before a variation to its first move', () => {
    const r = parsePgn('1. e4 e5 2. Nf3 ({ Alternative. } 2. Bc4) 2... Nc6 *', 'w', 'x');
    if (!r.ok) throw new Error(r.error.message);
    const all = Object.values(r.value.movesByFen).flat();
    expect(all.find((n) => n.san === 'Bc4')?.comment).toBe('Alternative.');
  });
});
```

## File: src/domain/pgn.ts
```typescript
import { chessFromKey, START_KEY, toPositionKey } from './fen';
import { applySan } from './moves';
import { addMove, createRepertoire } from './repertoire';
import type { PositionKey, Repertoire, RepertoireNode, Result, Side } from './types';

export type PgnErrorKind =
  | 'empty'
  | 'illegal-move'
  | 'unbalanced-parens'
  | 'unterminated-comment'
  | 'unterminated-header'
  | 'variation-without-move'
  | 'invalid-fen';

export interface PgnError {
  kind: PgnErrorKind;
  message: string;
  /** Plies played in the line where the error happened (0 = before the first move). */
  ply?: number;
  token?: string;
}

export type PgnToken =
  | { type: 'header'; name: string; value: string }
  | { type: 'comment'; text: string }
  | { type: 'open' }
  | { type: 'close' }
  | { type: 'move'; text: string }
  | { type: 'result'; text: string };

/** Sticky, so a header is matched in place instead of copying the rest of the text. */
const HEADER_RE = /\[\s*(\w+)\s+"((?:[^"\\]|\\.)*)"\s*\]/y;

/** Lichess embeds machine commands like [%clk 0:03:00], [%eval 0.3], [%csl Gb4], [%cal Ge2e4]; keep only the prose. */
function cleanComment(raw: string): string {
  return raw.replace(/\[%[^\]]*\]/g, ' ').replace(/\s+/g, ' ').trim();
}

const RESULTS = new Set(['1-0', '0-1', '1/2-1/2', '*']);

function fail<T>(error: PgnError): Result<T, PgnError> {
  return { ok: false, error };
}

/** `0-0` (zeros) is common in hand-written PGN; chess.js only knows the letter O. */
function normaliseCastling(token: string): string {
  return token.replace(/^0-0-0/, 'O-O-O').replace(/^0-0/, 'O-O');
}

/** Turn one whitespace-delimited word into a SAN token, or null for move numbers, NAGs, annotations. */
function wordToMove(word: string): string | null {
  if (/^\$\d+$/.test(word) || /^[!?]+$/.test(word) || /^\.+$/.test(word)) return null;
  const withoutNumber = word.replace(/^\d+\.+/, '');
  if (withoutNumber === '' || /^\d+$/.test(withoutNumber)) return null;
  return normaliseCastling(withoutNumber.replace(/[!?]+$/, ''));
}

export function tokenizePgn(text: string): Result<PgnToken[], PgnError> {
  const tokens: PgnToken[] = [];
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    if (/\s/.test(ch)) {
      i++;
    } else if (ch === '{') {
      const end = text.indexOf('}', i + 1);
      if (end < 0) return fail({ kind: 'unterminated-comment', message: 'A { comment is never closed.' });
      tokens.push({ type: 'comment', text: cleanComment(text.slice(i + 1, end)) });
      i = end + 1;
    } else if (ch === ';') {
      const end = text.indexOf('\n', i);
      i = end < 0 ? text.length : end + 1;
    } else if (ch === '%' && (i === 0 || text[i - 1] === '\n')) {
      const end = text.indexOf('\n', i);
      i = end < 0 ? text.length : end + 1;
    } else if (ch === '[') {
      HEADER_RE.lastIndex = i;
      const m = HEADER_RE.exec(text);
      if (!m) return fail({ kind: 'unterminated-header', message: 'A [tag "value"] header is malformed.' });
      tokens.push({ type: 'header', name: m[1], value: m[2] });
      i += m[0].length;
    } else if (ch === '(') {
      tokens.push({ type: 'open' });
      i++;
    } else if (ch === ')') {
      tokens.push({ type: 'close' });
      i++;
    } else {
      let j = i;
      while (j < text.length && !/[\s(){};]/.test(text[j])) j++;
      const word = text.slice(i, j);
      if (RESULTS.has(word)) {
        tokens.push({ type: 'result', text: word });
      } else {
        const move = wordToMove(word);
        if (move) tokens.push({ type: 'move', text: move });
      }
      i = j;
    }
  }
  return { ok: true, value: tokens };
}

interface Line {
  cur: PositionKey;
  /** Position before the last move: where a variation of that move starts. */
  prev: PositionKey | null;
  ply: number;
  /** The last move played, so a following comment can attach to it. */
  last: RepertoireNode | null;
  /** Comment seen before the first move of this line (a chapter or variation intro). */
  pending: string;
}

function startKeyFromHeaders(headers: Record<string, string>): Result<PositionKey, PgnError> {
  const fen = headers.FEN;
  if (fen === undefined) return { ok: true, value: START_KEY };
  try {
    const key = toPositionKey(fen);
    chessFromKey(key);
    return { ok: true, value: key };
  } catch {
    return fail({ kind: 'invalid-fen', message: `The [FEN "${fen}"] header is not a valid position.` });
  }
}

/** Parse a PGN (with nested variations) into a repertoire for `side`. Every move is validated by chess.js. */
export function parsePgn(text: string, side: Side, name: string, id = name): Result<Repertoire, PgnError> {
  const tokenized = tokenizePgn(text);
  if (!tokenized.ok) return tokenized;
  const tokens = tokenized.value;

  let headers: Record<string, string> = {};
  for (const t of tokens) {
    if (t.type === 'header') headers[t.name] = t.value;
    else break;
  }
  const start = startKeyFromHeaders(headers);
  if (!start.ok) return start;

  const rep = createRepertoire(id, name, side, start.value);
  let line: Line = { cur: start.value, prev: null, ply: 0, last: null, pending: '' };
  const stack: Line[] = [];
  let sawMovetext = false;
  let movesAdded = 0;

  for (const t of tokens) {
    if (t.type === 'header') {
      if (sawMovetext) {
        // A new game in the same file: restart from the shared start position.
        if (stack.length > 0) return fail({ kind: 'unbalanced-parens', message: 'A variation is still open at the end of a game.' });
        headers = {};
        sawMovetext = false;
        line = { cur: start.value, prev: null, ply: 0, last: null, pending: '' };
      }
      headers[t.name] = t.value;
      if (t.name === 'FEN') {
        const again = startKeyFromHeaders(headers);
        if (!again.ok) return again;
        if (again.value !== start.value) {
          return fail({ kind: 'invalid-fen', message: 'All games in one file must share the same start position.' });
        }
      }
    } else if (t.type === 'result') {
      if (stack.length > 0) return fail({ kind: 'unbalanced-parens', message: 'A variation is still open at the end of a game.' });
      line = { cur: start.value, prev: null, ply: 0, last: null, pending: '' };
    } else if (t.type === 'comment') {
      if (t.text) {
        if (line.last) line.last.comment = line.last.comment ? `${line.last.comment} ${t.text}` : t.text;
        else line.pending = line.pending ? `${line.pending} ${t.text}` : t.text;
      }
    } else if (t.type === 'open') {
      sawMovetext = true;
      if (!line.prev) {
        return fail({ kind: 'variation-without-move', message: 'A ( variation must follow a move.', ply: line.ply });
      }
      stack.push(line);
      line = { cur: line.prev, prev: null, ply: line.ply - 1, last: null, pending: '' };
    } else if (t.type === 'close') {
      const outer = stack.pop();
      if (!outer) return fail({ kind: 'unbalanced-parens', message: 'A ) has no matching (.', ply: line.ply });
      line = outer;
    } else {
      sawMovetext = true;
      const played = applySan(line.cur, t.text);
      if (!played) {
        return fail({
          kind: 'illegal-move',
          message: `"${t.text}" is not a legal, unambiguous move after ${line.ply} ply.`,
          ply: line.ply + 1,
          token: t.text,
        });
      }
      const node = addMove(rep, {
        fen: line.cur,
        san: played.san,
        uci: played.uci,
        nextFen: played.nextFen,
      });
      movesAdded++;
      if (line.pending && !node.comment?.includes(line.pending)) {
        node.comment = node.comment ? `${line.pending} ${node.comment}` : line.pending;
      }
      line = { cur: played.nextFen, prev: line.cur, ply: line.ply + 1, last: node, pending: '' };
    }
  }

  if (stack.length > 0) return fail({ kind: 'unbalanced-parens', message: 'A ( variation is never closed.' });
  if (movesAdded === 0) return fail({ kind: 'empty', message: 'No moves were found in that PGN.' });
  return { ok: true, value: rep };
}
```

## File: src/domain/repertoire.test.ts
```typescript
import { describe, expect, it } from 'vitest';
import { START_KEY } from './fen';
import { parsePgn } from './pgn';
import { addMove, countMoves, createRepertoire, guessUserSide, isRepertoireMove, movesAt, userPositions } from './repertoire';
import type { Side } from './types';

const parse = (pgn: string, side: Side = 'w') => {
  const r = parsePgn(pgn, side, 'T');
  if (!r.ok) throw new Error(r.error.message);
  return r.value;
};

describe('addMove', () => {
  it('dedupes by uci and merges comments', () => {
    const rep = createRepertoire('r', 'R', 'w', START_KEY);
    const node = { fen: START_KEY, san: 'e4', uci: 'e2e4', nextFen: 'x' };
    addMove(rep, { ...node, comment: 'One.' });
    addMove(rep, { ...node, comment: 'Two.' });
    addMove(rep, { ...node, comment: 'Two.' });
    expect(movesAt(rep, START_KEY)).toHaveLength(1);
    expect(movesAt(rep, START_KEY)[0].comment).toBe('One. Two.');
  });
});

describe('queries', () => {
  const rep = parse('1. e4 e5 (1... c5) 2. Nf3 Nc6');

  it('lists only positions where the user is to move', () => {
    expect(userPositions(rep)).toHaveLength(2);
  });

  it('knows which moves are in the repertoire', () => {
    expect(isRepertoireMove(rep, START_KEY, 'e2e4')).toBe(true);
    expect(isRepertoireMove(rep, START_KEY, 'd2d4')).toBe(false);
    expect(movesAt(rep, 'nowhere')).toEqual([]);
    expect(countMoves(rep)).toBe(5);
  });
});

describe('guessUserSide', () => {
  it('picks White when Black is the side that branches', () => {
    expect(guessUserSide(parse('1. e4 e5 (1... c5) (1... e6) 2. Nf3 Nc6 (2... d6)'))).toBe('w');
  });

  it('picks Black when White is the side that branches', () => {
    expect(guessUserSide(parse('1. e4 c6 2. d4 (2. Nf3) (2. c4) d5'))).toBe('b');
  });

  it('defaults to White on a tie', () => {
    expect(guessUserSide(parse('1. e4 e5'))).toBe('w');
  });
});
```

## File: src/domain/repertoire.ts
```typescript
import { sideToMove } from './fen';
import type { PositionKey, Repertoire, RepertoireNode, Side } from './types';

export function createRepertoire(id: string, name: string, side: Side, startFen: PositionKey): Repertoire {
  return { id, name, side, startFen, movesByFen: {} };
}

/**
 * Add a move to the repertoire (mutates `rep`; used while building one).
 * Moves are de-duplicated by UCI per position, so transpositions and repeated lines merge.
 * Comments are kept: a new one is appended unless the move already carries it.
 */
export function addMove(rep: Repertoire, node: RepertoireNode): RepertoireNode {
  const list = rep.movesByFen[node.fen] ?? (rep.movesByFen[node.fen] = []);
  const existing = list.find((n) => n.uci === node.uci);
  if (!existing) {
    list.push(node);
    return node;
  }
  if (node.comment && !existing.comment?.includes(node.comment)) {
    existing.comment = existing.comment ? `${existing.comment} ${node.comment}` : node.comment;
  }
  return existing;
}

export function movesAt(rep: Repertoire, key: PositionKey): readonly RepertoireNode[] {
  return rep.movesByFen[key] ?? [];
}

export function isRepertoireMove(rep: Repertoire, key: PositionKey, uci: string): boolean {
  return movesAt(rep, key).some((n) => n.uci === uci);
}

/** Positions where the user is to move and the repertoire has at least one answer: the drillable cards. */
export function userPositions(rep: Repertoire): PositionKey[] {
  return Object.keys(rep.movesByFen).filter(
    (key) => sideToMove(key) === rep.side && rep.movesByFen[key].length > 0,
  );
}

export function countMoves(rep: Repertoire): number {
  return Object.values(rep.movesByFen).reduce((sum, nodes) => sum + nodes.length, 0);
}

/**
 * Guess which side a PGN was written for: the user's side usually has one chosen move per position,
 * while the opponent's side branches. The side with fewer branching positions is the user's; ties favour White.
 */
export function guessUserSide(rep: Repertoire): Side {
  let whiteBranches = 0;
  let blackBranches = 0;
  for (const [key, nodes] of Object.entries(rep.movesByFen)) {
    if (nodes.length < 2) continue;
    if (sideToMove(key) === 'w') whiteBranches++;
    else blackBranches++;
  }
  return blackBranches < whiteBranches ? 'b' : 'w';
}
```

## File: src/domain/repertoireIntegrity.test.ts
```typescript
import { describe, expect, it } from 'vitest';
import { START_KEY } from './fen';
import { parsePgn } from './pgn';
import { checkRepertoireIntegrity } from './repertoireIntegrity';
import type { Repertoire } from './types';

function good(): Repertoire {
  const r = parsePgn('1. e4 e5 (1... c5) 2. Nf3 Nc6 3. Bc4 Nf6 4. O-O', 'w', 'T');
  if (!r.ok) throw new Error(r.error.message);
  return r.value;
}

const kinds = (rep: Repertoire) => checkRepertoireIntegrity(rep).map((i) => i.kind);

describe('checkRepertoireIntegrity', () => {
  it('finds nothing wrong with a parsed repertoire', () => {
    expect(checkRepertoireIntegrity(good())).toEqual([]);
  });

  it('flags a move that is illegal where it is stored', () => {
    const rep = good();
    rep.movesByFen[START_KEY][0].san = 'e5';
    expect(kinds(rep)).toContain('illegal-san');
  });

  it('flags an ambiguous or sloppy SAN', () => {
    const rep = good();
    rep.movesByFen[START_KEY][0].san = 'Nf3';
    rep.movesByFen[START_KEY][0].uci = 'g1f3';
    expect(kinds(rep)).toContain('next-fen-mismatch');
  });

  it('flags a wrong UCI', () => {
    const rep = good();
    rep.movesByFen[START_KEY][0].uci = 'e2e3';
    expect(kinds(rep)).toContain('uci-mismatch');
  });

  it('flags a wrong resulting position', () => {
    const rep = good();
    rep.movesByFen[START_KEY][0].nextFen = START_KEY;
    expect(kinds(rep)).toContain('next-fen-mismatch');
  });

  it('flags duplicate moves and key mismatches', () => {
    const rep = good();
    rep.movesByFen[START_KEY].push({ ...rep.movesByFen[START_KEY][0] });
    expect(kinds(rep)).toContain('duplicate-uci');
    rep.movesByFen[START_KEY][0].fen = 'x';
    expect(kinds(rep)).toContain('key-mismatch');
  });

  it('flags positions that cannot be reached from the start', () => {
    const rep = good();
    rep.movesByFen['4k3/8/8/8/8/8/8/4K3 w - -'] = [];
    expect(kinds(rep)).toContain('unreachable');
  });

  it('flags a bad start position', () => {
    const rep = good();
    rep.startFen = 'garbage w - -';
    expect(kinds(rep)).toEqual(['bad-start']);
  });
});
```

## File: src/domain/repertoireIntegrity.ts
```typescript
import { chessFromKey, sideToMove, toPositionKey } from './fen';
import { applySan } from './moves';
import type { PositionKey, Repertoire } from './types';

export type IntegrityKind =
  | 'bad-start'
  | 'key-mismatch'
  | 'illegal-san'
  | 'uci-mismatch'
  | 'next-fen-mismatch'
  | 'duplicate-uci'
  | 'turn-not-alternating'
  | 'unreachable';

export interface IntegrityIssue {
  kind: IntegrityKind;
  key: PositionKey;
  san?: string;
  detail: string;
}

/**
 * Re-check every stored move against chess.js, independent of how the repertoire was built.
 * An empty result means: every move is legal where it is stored, its UCI and resulting position are
 * what chess.js says, no position repeats a move, and everything is reachable from the start.
 */
export function checkRepertoireIntegrity(rep: Repertoire): IntegrityIssue[] {
  const issues: IntegrityIssue[] = [];
  try {
    chessFromKey(rep.startFen);
  } catch {
    return [{ kind: 'bad-start', key: rep.startFen, detail: 'startFen is not a valid position.' }];
  }

  for (const [key, nodes] of Object.entries(rep.movesByFen)) {
    const seen = new Set<string>();
    for (const node of nodes) {
      const at = { key, san: node.san };
      if (node.fen !== key) {
        issues.push({ kind: 'key-mismatch', ...at, detail: `Stored under a different key than node.fen (${node.fen}).` });
      }
      if (seen.has(node.uci)) issues.push({ kind: 'duplicate-uci', ...at, detail: `${node.uci} appears twice.` });
      seen.add(node.uci);

      const played = applySan(key, node.san);
      if (!played) {
        issues.push({ kind: 'illegal-san', ...at, detail: `${node.san} is not legal or is ambiguous here.` });
        continue;
      }
      if (played.uci !== node.uci) {
        issues.push({ kind: 'uci-mismatch', ...at, detail: `Expected ${played.uci}, stored ${node.uci}.` });
      }
      if (played.nextFen !== node.nextFen || toPositionKey(node.nextFen) !== node.nextFen) {
        issues.push({ kind: 'next-fen-mismatch', ...at, detail: `chess.js gives ${played.nextFen}.` });
      }
      if (sideToMove(played.nextFen) === sideToMove(key)) {
        issues.push({ kind: 'turn-not-alternating', ...at, detail: 'The same side is to move afterwards.' });
      }
    }
  }

  const reached = new Set<PositionKey>([rep.startFen]);
  const queue: PositionKey[] = [rep.startFen];
  while (queue.length > 0) {
    const key = queue.pop()!;
    for (const n of rep.movesByFen[key] ?? []) {
      if (!reached.has(n.nextFen)) {
        reached.add(n.nextFen);
        queue.push(n.nextFen);
      }
    }
  }
  for (const key of Object.keys(rep.movesByFen)) {
    if (!reached.has(key)) issues.push({ kind: 'unreachable', key, detail: 'Not reachable from startFen.' });
  }
  return issues;
}
```

## File: src/domain/review.test.ts
```typescript
import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import { EngineAbortError } from './engine';
import type { EngineScore } from './engine';
import { FakeChessEngine } from './fakeEngine';
import { START_FEN } from './fen';
import { classifyDrop, LOSS_THRESHOLDS, reviewGame, winChance } from './review';
import type { SparringMove } from './sparring';
import type { Side } from './types';

/** Build the SparringMove list for a game, alternating from White. `user` says which side is yours. */
function game(sans: string[], user: Side, startFen = START_FEN): SparringMove[] {
  const chess = new Chess(startFen);
  return sans.map((san, i) => {
    const fenBefore = chess.fen();
    const mover = chess.turn();
    const m = chess.move(san);
    return { ply: i + 1, by: mover === user ? 'you' : 'engine', san: m.san, uci: m.lan, fenBefore, fenAfter: chess.fen() };
  });
}

interface Table {
  [fen: string]: { best?: string; cp?: number; score?: EngineScore };
}

/** An analysis engine driven by a lookup table of FEN → (best move, side-to-move score). */
function tableEngine(table: Table) {
  return new FakeChessEngine({
    pick: (fen) => table[fen]?.best ?? null,
    score: (fen) => table[fen]?.score ?? { kind: 'cp', value: table[fen]?.cp ?? 0 },
  });
}

describe('classification', () => {
  it('maps a winning-chance drop to a class at the documented thresholds', () => {
    expect(classifyDrop(0)).toBe('good');
    expect(classifyDrop(LOSS_THRESHOLDS.inaccuracy - 0.001)).toBe('good');
    expect(classifyDrop(LOSS_THRESHOLDS.inaccuracy)).toBe('inaccuracy');
    expect(classifyDrop(LOSS_THRESHOLDS.mistake)).toBe('mistake');
    expect(classifyDrop(LOSS_THRESHOLDS.blunder)).toBe('blunder');
    expect(classifyDrop(0.9)).toBe('blunder');
  });

  it('has a winning chance of one half when level and bounded by 0 and 1', () => {
    expect(winChance(0)).toBe(0.5);
    expect(winChance(3000)).toBeLessThan(1);
    expect(winChance(-3000)).toBeGreaterThan(0);
    expect(winChance(100)).toBeGreaterThan(winChance(50));
  });
});

describe('reviewGame', () => {
  const moves = game(['e4', 'e5'], 'w');
  const [e4] = moves;

  /** Position after 1.e4 is searched from Black's side; user POV is the negation. */
  const verdict = (best: number, played: number) =>
    reviewGame(
      tableEngine({
        [e4.fenBefore]: { best: 'd2d4', cp: best },
        [e4.fenAfter]: { cp: -played },
      }),
      moves,
      'w',
      { movetimeMs: 50 },
    ).then((r) => r.moves[0]);

  it('does not analyse again when you played the engine\'s move', async () => {
    const engine = tableEngine({ [e4.fenBefore]: { best: 'e2e4', cp: 30 } });
    const r = await reviewGame(engine, moves, 'w', { movetimeMs: 50 });
    expect(r.moves[0]).toMatchObject({ cls: 'best', lossCp: 0, drop: 0, bestUci: 'e2e4', bestSan: 'e4' });
    expect(engine.calls).toHaveLength(1);
  });

  it('calls a small slip an inaccuracy, a bigger one a mistake, a collapse a blunder', async () => {
    expect((await verdict(100, 100)).cls).toBe('good');
    expect((await verdict(100, 60)).cls).toBe('good');
    expect((await verdict(100, 20)).cls).toBe('inaccuracy');
    expect((await verdict(100, -20)).cls).toBe('mistake');
    expect((await verdict(100, -300)).cls).toBe('blunder');
  });

  it('records both evaluations from your point of view and the centipawns lost', async () => {
    const a = await verdict(100, -100);
    expect(a.evalBest).toEqual({ kind: 'cp', value: 100 });
    expect(a.evalPlayed).toEqual({ kind: 'cp', value: -100 });
    expect(a.lossCp).toBe(200);
    expect(a.bestSan).toBe('d4');
    expect(a.san).toBe('e4');
  });

  it('does not call it a blunder to give up a won position that is still won', async () => {
    const mate = await reviewGame(
      tableEngine({ [e4.fenBefore]: { best: 'd2d4', score: { kind: 'mate', value: 3 } }, [e4.fenAfter]: { cp: -900 } }),
      moves,
      'w',
      { movetimeMs: 50 },
    );
    expect(mate.moves[0].cls).toBe('good');
    expect(mate.moves[0].lossCp).toBeLessThanOrEqual(1500);
  });

  it('only reviews your own moves, for either colour', async () => {
    const asBlack = game(['e4', 'e5', 'Nf3'], 'b');
    const r = await reviewGame(tableEngine({}), asBlack, 'b', { movetimeMs: 10 });
    expect(r.moves.map((m) => m.san)).toEqual(['e5']);
  });

  it('reads Black\'s scores from Black\'s side', async () => {
    const g = game(['e4', 'e5'], 'b');
    const e5 = g[1];
    const r = await reviewGame(
      tableEngine({ [e5.fenBefore]: { best: 'c7c5', cp: 40 }, [e5.fenAfter]: { cp: -10 } }),
      g,
      'b',
      { movetimeMs: 10 },
    );
    // Before: Black to move, +40 for Black. After e5: White to move, White is at -10, so Black is at +10.
    expect(r.moves[0].evalBest).toEqual({ kind: 'cp', value: 40 });
    expect(r.moves[0].evalPlayed).toEqual({ kind: 'cp', value: 10 });
    expect(r.moves[0].lossCp).toBe(30);
  });

  it('treats a move that ends the game as fine without asking the engine about the final position', async () => {
    const mating = game(['f3', 'e5', 'g4', 'Qh4#'], 'b');
    const last = mating[3];
    const engine = tableEngine({ [last.fenBefore]: { best: 'd8h4', cp: 9000 } });
    const r = await reviewGame(engine, mating, 'b', { movetimeMs: 10 });
    expect(r.moves[r.moves.length - 1]).toMatchObject({ san: 'Qh4#', cls: 'best' });
    expect(engine.calls.some((c) => c.fen === last.fenAfter)).toBe(false);
  });

  it('flags only the inaccuracies, mistakes and blunders, in game order, and counts every class', async () => {
    const g = game(['e4', 'e5', 'Nf3', 'Nc6'], 'w');
    const [m1, , m3] = g;
    const r = await reviewGame(
      tableEngine({
        [m1.fenBefore]: { best: 'e2e4', cp: 30 },
        [m3.fenBefore]: { best: 'b1c3', cp: 30 },
        [m3.fenAfter]: { cp: 400 },
      }),
      g,
      'w',
      { movetimeMs: 10 },
    );
    expect(r.counts).toEqual({ best: 1, good: 0, inaccuracy: 0, mistake: 0, blunder: 1 });
    expect(r.flagged.map((m) => m.san)).toEqual(['Nf3']);
  });

  it('analyses at full strength, with the given think time, and never twice for the same position', async () => {
    const g = game(['Nf3', 'Nf6', 'Ng1', 'Ng8', 'Nf3', 'Nf6'], 'w');
    const engine = tableEngine({});
    await reviewGame(engine, g, 'w', { movetimeMs: 77 });
    expect(engine.calls.every((c) => c.options.elo === undefined && c.options.movetimeMs === 77)).toBe(true);
    const fens = engine.calls.map((c) => c.fen);
    expect(new Set(fens).size).toBe(fens.length);
  });

  it('reports progress and can be cancelled', async () => {
    const g = game(['e4', 'e5', 'Nf3', 'Nc6'], 'w');
    const seen: [number, number][] = [];
    await reviewGame(tableEngine({}), g, 'w', { movetimeMs: 10, onProgress: (d, t) => seen.push([d, t]) });
    expect(seen).toEqual([[0, 2], [1, 2], [2, 2]]);

    const c = new AbortController();
    c.abort();
    await expect(reviewGame(tableEngine({}), g, 'w', { movetimeMs: 10, signal: c.signal })).rejects.toThrow(EngineAbortError);
  });

  it('copes with an empty game', async () => {
    const r = await reviewGame(tableEngine({}), [], 'w', { movetimeMs: 10 });
    expect(r).toEqual({ moves: [], flagged: [], counts: { best: 0, good: 0, inaccuracy: 0, mistake: 0, blunder: 0 } });
  });
});
```

## File: src/domain/review.ts
```typescript
import { Chess } from 'chess.js';
import { EngineAbortError, scoreToCp, scoreToWhite } from './engine';
import type { ChessEngine, EngineScore } from './engine';
import type { SparringMove } from './sparring';
import type { Side } from './types';

export type MoveClass = 'best' | 'good' | 'inaccuracy' | 'mistake' | 'blunder';

/**
 * Drop in the chance of winning (0..1) that makes a move an inaccuracy, a mistake or a blunder.
 * Measured as winning chance rather than raw centipawns, so giving up a huge lead you still keep is not a blunder.
 */
export const LOSS_THRESHOLDS = { inaccuracy: 0.05, mistake: 0.1, blunder: 0.15 } as const;

/** Chance of winning for a score in centipawns, 0..1 (the curve Lichess fitted to real games). */
export function winChance(cp: number): number {
  return 1 / (1 + Math.exp(-0.00368208 * cp));
}

export function classifyDrop(drop: number): MoveClass {
  if (drop >= LOSS_THRESHOLDS.blunder) return 'blunder';
  if (drop >= LOSS_THRESHOLDS.mistake) return 'mistake';
  if (drop >= LOSS_THRESHOLDS.inaccuracy) return 'inaccuracy';
  return 'good';
}

export interface AnalysedMove {
  ply: number;
  san: string;
  uci: string;
  fenBefore: string;
  fenAfter: string;
  bestUci: string | null;
  bestSan: string | null;
  /** Evaluations from the user's point of view: what the best move kept, and what the move played left. */
  evalBest: EngineScore;
  evalPlayed: EngineScore;
  /** Centipawns lost against the best move, never negative. Mate scores are capped for display. */
  lossCp: number;
  /** Winning-chance drop, 0..1. */
  drop: number;
  cls: MoveClass;
}

export interface GameReview {
  moves: AnalysedMove[];
  /** The moves worth looking at: inaccuracies, mistakes and blunders, in game order. */
  flagged: AnalysedMove[];
  counts: Record<MoveClass, number>;
}

export interface ReviewOptions {
  movetimeMs: number;
  signal?: AbortSignal;
  onProgress?: (done: number, total: number) => void;
}

const DISPLAY_CAP_CP = 1500;

function sanFor(fen: string, uci: string | null): string | null {
  if (!uci) return null;
  try {
    return new Chess(fen).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).san;
  } catch {
    return null;
  }
}

function sideToMoveOf(fen: string): Side {
  return fen.split(' ')[1] === 'b' ? 'b' : 'w';
}

/** Verdict of a finished position for the player who just moved, or null if play goes on. */
function terminalScore(fen: string): EngineScore | null {
  const chess = new Chess(fen);
  if (chess.isCheckmate()) return { kind: 'mate', value: 0 };
  if (chess.isGameOver()) return { kind: 'cp', value: 0 };
  return null;
}

/**
 * Judge each of your moves with the engine at full strength: how good was the best move, and how good was yours.
 * Positions are analysed at most once, so repeated positions and the best move itself cost nothing extra.
 */
export async function reviewGame(
  engine: ChessEngine,
  moves: readonly SparringMove[],
  userSide: Side,
  options: ReviewOptions,
): Promise<GameReview> {
  const mine = moves.filter((m) => m.by === 'you');
  const cache = new Map<string, Promise<{ bestMove: string | null; score: EngineScore | null }>>();
  const analyse = (fen: string) => {
    let hit = cache.get(fen);
    if (!hit) {
      hit = engine.getBestMove(fen, { movetimeMs: options.movetimeMs, signal: options.signal });
      cache.set(fen, hit);
    }
    return hit;
  };
  /** Score of `fen` from the user's point of view. */
  const forUser = (score: EngineScore | null, fen: string): EngineScore => {
    if (!score) return { kind: 'cp', value: 0 };
    return userSide === sideToMoveOf(fen) ? score : scoreToWhite(score, 'b');
  };

  const analysed: AnalysedMove[] = [];
  options.onProgress?.(0, mine.length);
  for (const m of mine) {
    if (options.signal?.aborted) throw new EngineAbortError();
    const best = await analyse(m.fenBefore);
    const evalBest = forUser(best.score, m.fenBefore);
    let evalPlayed: EngineScore;
    if (best.bestMove === m.uci) {
      evalPlayed = evalBest;
    } else {
      const ended = terminalScore(m.fenAfter);
      if (ended) {
        evalPlayed = ended.kind === 'mate' ? { kind: 'mate', value: 1 } : ended;
      } else {
        const after = await analyse(m.fenAfter);
        evalPlayed = forUser(after.score, m.fenAfter);
      }
    }
    const cpBest = scoreToCp(evalBest);
    const cpPlayed = scoreToCp(evalPlayed);
    const drop = best.bestMove === m.uci ? 0 : Math.max(0, winChance(cpBest) - winChance(cpPlayed));
    const lossCp = best.bestMove === m.uci ? 0 : Math.min(DISPLAY_CAP_CP, Math.max(0, cpBest - cpPlayed));
    analysed.push({
      ply: m.ply,
      san: m.san,
      uci: m.uci,
      fenBefore: m.fenBefore,
      fenAfter: m.fenAfter,
      bestUci: best.bestMove,
      bestSan: sanFor(m.fenBefore, best.bestMove),
      evalBest,
      evalPlayed,
      lossCp,
      drop,
      cls: best.bestMove === m.uci ? 'best' : classifyDrop(drop),
    });
    options.onProgress?.(analysed.length, mine.length);
  }

  const counts: Record<MoveClass, number> = { best: 0, good: 0, inaccuracy: 0, mistake: 0, blunder: 0 };
  for (const a of analysed) counts[a.cls]++;
  return {
    moves: analysed,
    flagged: analysed.filter((a) => a.cls === 'inaccuracy' || a.cls === 'mistake' || a.cls === 'blunder'),
    counts,
  };
}
```

## File: src/domain/scheduler.contract.ts
```typescript
import { describe, expect, it } from 'vitest';
import { DAY_MS } from './scheduler';
import type { IScheduler } from './scheduler';
import type { CardProgress } from './types';

const T0 = Date.UTC(2026, 0, 1, 12);

function finite(card: CardProgress): boolean {
  return [card.stability, card.difficulty, card.reps, card.lapses, card.lastReviewAt, card.dueAt].every(Number.isFinite);
}

/** Behaviour every scheduler must have, whatever its algorithm. Call it from a `*.test.ts` file. */
export function schedulerContract(name: string, make: () => IScheduler): void {
  describe(`${name} satisfies IScheduler`, () => {
    const s = make();

    it('starts new and due', () => {
      const c = s.newCard('k', T0);
      expect(s.masteryOf(c)).toBe('new');
      expect(s.isDue(c, T0)).toBe(true);
      expect(s.isDue(undefined, T0)).toBe(true);
      expect(s.masteryOf(undefined)).toBe('new');
      expect(c.positionKey).toBe('k');
    });

    it('does not mutate the card it reviews', () => {
      const c = s.newCard('k', T0);
      const snapshot = { ...c };
      s.review(c, 'good', T0);
      expect(c).toEqual(snapshot);
    });

    it('good pushes the due date into the future and leaves "new"', () => {
      const c = s.review(s.newCard('k', T0), 'good', T0);
      expect(c.dueAt).toBeGreaterThan(T0);
      expect(s.isDue(c, T0)).toBe(false);
      expect(s.masteryOf(c)).not.toBe('new');
    });

    it('again makes the card due now, counts a lapse and is never "new" afterwards', () => {
      let c = s.review(s.newCard('k', T0), 'good', T0);
      c = s.review(c, 'again', T0 + DAY_MS);
      expect(c.dueAt).toBe(T0 + DAY_MS);
      expect(c.lapses).toBe(1);
      expect(s.masteryOf(c)).toBe('learning');
    });

    it('is due exactly from dueAt onwards', () => {
      const c = s.review(s.newCard('k', T0), 'good', T0);
      expect(s.isDue(c, c.dueAt - 1)).toBe(false);
      expect(s.isDue(c, c.dueAt)).toBe(true);
      expect(s.isDue(c, c.dueAt + DAY_MS)).toBe(true);
    });

    it('grading well on schedule never schedules sooner than the previous interval', () => {
      let c = s.newCard('k', T0);
      let now = T0;
      let previous = 0;
      for (let i = 0; i < 8; i++) {
        c = s.review(c, 'good', now);
        const interval = c.dueAt - now;
        expect(interval).toBeGreaterThanOrEqual(previous);
        previous = interval;
        now = c.dueAt;
      }
    });

    it('stays finite under any mix of grades', () => {
      let c = s.newCard('k', T0);
      let now = T0;
      const grades = ['again', 'hard', 'good', 'good', 'again', 'again', 'hard', 'good', 'good', 'good'] as const;
      for (let i = 0; i < 60; i++) {
        c = s.review(c, grades[i % grades.length], now);
        expect(finite(c)).toBe(true);
        now = Math.max(now, c.dueAt) + (i % 3) * 3_600_000;
      }
    });

    it('reports a recall probability between 0 and 1 that falls over time', () => {
      const c = s.review(s.newCard('k', T0), 'good', T0);
      const soon = s.retrievability(c, T0 + 1000);
      const late = s.retrievability(c, T0 + 60 * DAY_MS);
      expect(soon).toBeLessThanOrEqual(1);
      expect(late).toBeGreaterThanOrEqual(0);
      expect(late).toBeLessThan(soon);
      expect(s.retrievability(s.newCard('k', T0), T0)).toBe(0);
    });
  });
}
```

## File: src/domain/scheduler.ts
```typescript
import type { CardProgress, Grade, Mastery, PositionKey } from './types';

export const DAY_MS = 86_400_000;

/**
 * Port for a spaced-repetition algorithm. The rest of the domain (drill planning, stats) only
 * knows this interface, so FSRS can be swapped for another scheduler in one place (`App.tsx`).
 */
export interface IScheduler {
  readonly id: string;
  /** A card that has never been reviewed. It is due immediately. */
  newCard(key: PositionKey, now: number): CardProgress;
  /** The card after one review. Pure: never mutates `card`. */
  review(card: CardProgress, grade: Grade, now: number): CardProgress;
  /** A position with no card yet is new, and new cards are due. */
  isDue(card: CardProgress | undefined, now: number): boolean;
  masteryOf(card: CardProgress | undefined): Mastery;
  /** Probability (0..1) that the position is recalled at `now`. 0 for a card never reviewed. */
  retrievability(card: CardProgress, now: number): number;
}

/** Midnight at the end of the local day containing `now`. */
export function endOfLocalDay(now: number): number {
  const d = new Date(now);
  d.setHours(23, 59, 59, 999);
  return d.getTime();
}
```

## File: src/domain/serialize.test.ts
```typescript
import { describe, expect, it } from 'vitest';
import { decodeState, EMPTY_STATE, encodeState, MAX_ATTEMPTS, type StoredState } from './serialize';
import { fsrsScheduler } from './fsrs';
import { DAY_MS } from './scheduler';

const newCard = (key: string, now: number) => fsrsScheduler.newCard(key, now);

const state: StoredState = {
  customRepertoires: [{ id: 'c1', name: 'Mine', side: 'b', pgn: '1. e4 c5' }],
  cards: { k: newCard('k', 1000) },
  attempts: [{ at: 1, positionKey: 'k', firstTry: true }],
  selectedId: 'c1',
  mistakes: {},
  mistakeCards: {},
};

describe('serialize', () => {
  it('round-trips', () => {
    const r = decodeState(encodeState(state));
    expect(r).toEqual({ ok: true, value: state });
  });

  it('round-trips the empty state', () => {
    expect(decodeState(encodeState(EMPTY_STATE))).toEqual({ ok: true, value: EMPTY_STATE });
  });

  it('rejects invalid JSON, wrong shapes and other versions', () => {
    expect(decodeState('{oops').ok).toBe(false);
    expect(decodeState('[]').ok).toBe(false);
    expect(decodeState('{"version":99}').ok).toBe(false);
    expect(decodeState('{"version":0}').ok).toBe(false);
  });

  it('drops malformed records but keeps good ones', () => {
    const json = JSON.stringify({
      version: 2,
      customRepertoires: [{ id: 1 }, state.customRepertoires[0]],
      cards: { k: state.cards.k, bad: { positionKey: 'bad' }, other: { ...state.cards.k, positionKey: 'mismatch' } },
      attempts: [{ at: 'x' }, state.attempts[0]],
    });
    const r = decodeState(json);
    expect(r.ok && r.value.customRepertoires).toHaveLength(1);
    expect(r.ok && Object.keys(r.value.cards)).toEqual(['k']);
    expect(r.ok && r.value.attempts).toHaveLength(1);
  });

  it('keeps only the most recent attempts', () => {
    const many = Array.from({ length: MAX_ATTEMPTS + 50 }, (_, i) => ({ at: i, positionKey: 'k', firstTry: true }));
    const r = decodeState(encodeState({ ...state, attempts: many }));
    expect(r.ok && r.value.attempts).toHaveLength(MAX_ATTEMPTS);
    expect(r.ok && r.value.attempts[0].at).toBe(50);
  });
});

describe('migration from the SM-2 store (version 1)', () => {
  const T = Date.UTC(2026, 0, 10);
  const v1 = (cards: Record<string, unknown>) =>
    JSON.stringify({ version: 1, customRepertoires: [], attempts: [], selectedId: 'x', cards });
  const sm2 = (key: string, o: Record<string, number>) => ({
    positionKey: key,
    intervalDays: 6,
    easeFactor: 2.5,
    repetitions: 2,
    lapses: 0,
    dueAt: T + 2 * DAY_MS,
    ...o,
  });

  it('keeps due dates, lapses and review counts, and derives FSRS state', () => {
    const r = decodeState(v1({ a: sm2('a', {}) }));
    if (!r.ok) throw new Error(r.error);
    expect(r.value.cards.a).toMatchObject({ positionKey: 'a', reps: 2, lapses: 0, dueAt: T + 2 * DAY_MS, stability: 6 });
    expect(r.value.cards.a.lastReviewAt).toBe(T + 2 * DAY_MS - 6 * DAY_MS);
    expect(r.value.cards.a.difficulty).toBeCloseTo(5, 5);
    expect(r.value.selectedId).toBe('x');
  });

  it('maps a low ease to high difficulty and a high ease to low difficulty, within 1..10', () => {
    const r = decodeState(v1({ hard: sm2('hard', { easeFactor: 1.3 }), easy: sm2('easy', { easeFactor: 3.5 }), floor: sm2('floor', { easeFactor: -4 }) }));
    if (!r.ok) throw new Error(r.error);
    const { hard, easy, floor } = r.value.cards;
    expect(hard.difficulty).toBeGreaterThan(easy.difficulty);
    for (const c of [hard, easy, floor]) {
      expect(c.difficulty).toBeGreaterThanOrEqual(1);
      expect(c.difficulty).toBeLessThanOrEqual(10);
    }
  });

  it('drops cards that were never reviewed so they come back as new', () => {
    const r = decodeState(v1({ n: sm2('n', { repetitions: 0, lapses: 0, intervalDays: 0 }) }));
    expect(r.ok && r.value.cards).toEqual({});
  });

  it('turns a lapsed card with no interval into a due learning card with minimum stability', () => {
    const r = decodeState(v1({ l: sm2('l', { repetitions: 0, lapses: 2, intervalDays: 0, dueAt: T }) }));
    if (!r.ok) throw new Error(r.error);
    expect(r.value.cards.l.stability).toBeGreaterThan(0);
    expect(r.value.cards.l.lapses).toBe(2);
    expect(fsrsScheduler.masteryOf(r.value.cards.l)).toBe('learning');
    expect(fsrsScheduler.isDue(r.value.cards.l, T)).toBe(true);
  });

  it('keeps a long-interval card mastered', () => {
    const r = decodeState(v1({ m: sm2('m', { intervalDays: 40, repetitions: 6 }) }));
    if (!r.ok) throw new Error(r.error);
    expect(fsrsScheduler.masteryOf(r.value.cards.m)).toBe('mastered');
  });

  it('drops garbage SM-2 records and re-encodes as version 2', () => {
    const r = decodeState(v1({ a: sm2('a', {}), junk: { positionKey: 'junk' }, wrongKey: sm2('other', {}) }));
    if (!r.ok) throw new Error(r.error);
    expect(Object.keys(r.value.cards)).toEqual(['a']);
    expect(JSON.parse(encodeState(r.value)).version).toBe(2);
    const again = decodeState(encodeState(r.value));
    expect(again).toEqual({ ok: true, value: r.value });
  });
});

describe('mistake deck persistence', () => {
  const item = { key: 'k', side: 'w', bestUci: 'e2e4', bestSan: 'e4', playedSan: 'a3', lossCp: 200, cls: 'mistake', addedAt: 5 } as const;

  it('round-trips the deck and its cards', () => {
    const full: StoredState = { ...state, mistakes: { k: item }, mistakeCards: { k: newCard('k', 1000) } };
    expect(decodeState(encodeState(full))).toEqual({ ok: true, value: full });
  });

  it('reads older saves that have no deck as empty', () => {
    const r = decodeState(JSON.stringify({ version: 2, cards: {}, attempts: [] }));
    expect(r.ok && r.value.mistakes).toEqual({});
    expect(r.ok && r.value.mistakeCards).toEqual({});
  });

  it('drops malformed or mismatched deck records', () => {
    const json = JSON.stringify({
      version: 2,
      mistakes: { k: item, bad: { key: 'bad' }, other: { ...item, key: 'mismatch' }, cls: { ...item, key: 'cls', cls: 'best' } },
      mistakeCards: { k: newCard('k', 1), junk: 5 },
    });
    const r = decodeState(json);
    expect(r.ok && Object.keys(r.value.mistakes)).toEqual(['k']);
    expect(r.ok && Object.keys(r.value.mistakeCards)).toEqual(['k']);
  });
});
```

## File: src/domain/serialize.ts
```typescript
import type { MistakeDeck, MistakeItem } from './mistakes';
import { DAY_MS } from './scheduler';
import type { AttemptRecord, CardMap, CardProgress, PgnSource, Result, Side } from './types';

export const STORE_VERSION = 2;
export const MAX_ATTEMPTS = 500;

export interface StoredState {
  customRepertoires: PgnSource[];
  cards: CardMap;
  attempts: AttemptRecord[];
  selectedId: string | null;
  /** Positions you got wrong while sparring, and their review schedule (kept apart from repertoire cards). */
  mistakes: MistakeDeck;
  mistakeCards: CardMap;
}

export const EMPTY_STATE: StoredState = {
  customRepertoires: [],
  cards: {},
  attempts: [],
  selectedId: null,
  mistakes: {},
  mistakeCards: {},
};

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isStr = (v: unknown): v is string => typeof v === 'string';
const isSide = (v: unknown): v is Side => v === 'w' || v === 'b';

function toCard(v: unknown): CardProgress | null {
  if (!isObj(v)) return null;
  const { positionKey, stability, difficulty, reps, lapses, lastReviewAt, dueAt } = v;
  if (!isStr(positionKey) || !isNum(stability) || !isNum(difficulty) || !isNum(reps)) return null;
  if (!isNum(lapses) || !isNum(lastReviewAt) || !isNum(dueAt)) return null;
  return { positionKey, stability, difficulty, reps, lapses, lastReviewAt, dueAt };
}

const clamp = (x: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, x));

/**
 * Version 1 stored SM-2 cards (interval, ease, repetitions). Carry them over to FSRS state:
 * the interval is the best estimate of stability, and ease (1.3 hard .. 2.5 default) maps onto difficulty (~9 .. 5).
 * Never-reviewed cards are dropped so they come back as new.
 */
function toCardFromSm2(v: unknown): CardProgress | null {
  if (!isObj(v)) return null;
  const { positionKey, intervalDays, easeFactor, repetitions, dueAt, lapses } = v;
  if (!isStr(positionKey) || !isNum(intervalDays) || !isNum(easeFactor)) return null;
  if (!isNum(repetitions) || !isNum(dueAt) || !isNum(lapses)) return null;
  if (repetitions === 0 && lapses === 0) return null;
  return {
    positionKey,
    stability: Math.max(0.5, intervalDays),
    difficulty: clamp(5 + (2.5 - easeFactor) * (4 / 1.2), 1, 10),
    reps: Math.max(1, repetitions),
    lapses,
    lastReviewAt: dueAt - intervalDays * DAY_MS,
    dueAt,
  };
}

const CLASSES = ['inaccuracy', 'mistake', 'blunder'] as const;

function toMistake(v: unknown): MistakeItem | null {
  if (!isObj(v)) return null;
  const { key, side, bestUci, bestSan, playedSan, lossCp, cls, addedAt } = v;
  if (!isStr(key) || !isSide(side) || !isStr(bestUci) || !isStr(bestSan) || !isStr(playedSan)) return null;
  if (!isNum(lossCp) || !isNum(addedAt)) return null;
  if (!CLASSES.some((c) => c === cls)) return null;
  return { key, side, bestUci, bestSan, playedSan, lossCp, cls: cls as MistakeItem['cls'], addedAt };
}

function readCards(raw: unknown, read: (v: unknown) => CardProgress | null): CardMap {
  const cards: CardMap = {};
  if (!isObj(raw)) return cards;
  for (const [key, value] of Object.entries(raw)) {
    const card = read(value);
    if (card && card.positionKey === key) cards[key] = card;
  }
  return cards;
}

function toSource(v: unknown): PgnSource | null {
  if (!isObj(v) || !isStr(v.id) || !isStr(v.name) || !isSide(v.side) || !isStr(v.pgn)) return null;
  return { id: v.id, name: v.name, side: v.side, pgn: v.pgn };
}

function toAttempt(v: unknown): AttemptRecord | null {
  if (!isObj(v) || !isNum(v.at) || !isStr(v.positionKey) || typeof v.firstTry !== 'boolean') return null;
  return { at: v.at, positionKey: v.positionKey, firstTry: v.firstTry };
}

function readMistakes(raw: unknown): MistakeDeck {
  const deck: MistakeDeck = {};
  if (!isObj(raw)) return deck;
  for (const [key, value] of Object.entries(raw)) {
    const item = toMistake(value);
    if (item && item.key === key) deck[key] = item;
  }
  return deck;
}

export function encodeState(state: StoredState): string {
  return JSON.stringify({
    version: STORE_VERSION,
    customRepertoires: state.customRepertoires,
    cards: state.cards,
    attempts: state.attempts.slice(-MAX_ATTEMPTS),
    selectedId: state.selectedId,
    mistakes: state.mistakes,
    mistakeCards: state.mistakeCards,
  });
}

/** Validate stored JSON. Bad individual records are dropped; a wrong version or malformed root is an error. */
export function decodeState(json: string): Result<StoredState, string> {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return { ok: false, error: 'Saved data is not valid JSON.' };
  }
  if (!isObj(raw)) return { ok: false, error: 'Saved data has the wrong shape.' };
  const version = raw.version;
  if (version !== STORE_VERSION && version !== 1) return { ok: false, error: `Unsupported saved-data version: ${String(raw.version)}.` };

  const cards = readCards(raw.cards, version === 1 ? toCardFromSm2 : toCard);
  const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
  return {
    ok: true,
    value: {
      customRepertoires: list(raw.customRepertoires).map(toSource).filter((s): s is PgnSource => s !== null),
      cards,
      attempts: list(raw.attempts).map(toAttempt).filter((a): a is AttemptRecord => a !== null).slice(-MAX_ATTEMPTS),
      selectedId: isStr(raw.selectedId) ? raw.selectedId : null,
      mistakes: readMistakes(raw.mistakes),
      mistakeCards: readCards(raw.mistakeCards, toCard),
    },
  };
}
```

## File: src/domain/sparring.test.ts
```typescript
import { describe, expect, it } from 'vitest';
import { FakeChessEngine } from './fakeEngine';
import { START_FEN } from './fen';
import { evalForDisplay, SparringSession } from './sparring';
import type { SparringConfig, SparringState } from './sparring';

const cfg = (over: Partial<SparringConfig> = {}): SparringConfig => ({
  startFen: START_FEN,
  userSide: 'w',
  elo: 1500,
  movetimeMs: 100,
  ...over,
});

/** An engine that answers with these moves in order. */
function scripted(moves: string[], extra: ConstructorParameters<typeof FakeChessEngine>[0] = {}) {
  const queue = [...moves];
  return new FakeChessEngine({ ...extra, pick: () => queue.shift() ?? null });
}

const settle = async (n = 20) => {
  for (let i = 0; i < n; i++) await Promise.resolve();
};

describe('starting a game', () => {
  it('waits for you when you are White, without asking the engine', async () => {
    const engine = new FakeChessEngine();
    const s = new SparringSession(engine);
    await s.start(cfg());
    expect(s.getState().phase).toBe('your-turn');
    expect(engine.initCount).toBe(1);
    expect(engine.calls).toHaveLength(0);
    expect(s.getState().moves).toEqual([]);
  });

  it('lets the engine open when you are Black', async () => {
    const engine = scripted(['e2e4']);
    const s = new SparringSession(engine);
    await s.start(cfg({ userSide: 'b' }));
    const st = s.getState();
    expect(st.phase).toBe('your-turn');
    expect(st.moves.map((m) => [m.by, m.san])).toEqual([['engine', 'e4']]);
    expect(st.lastMove).toEqual({ from: 'e2', to: 'e4' });
    expect(engine.calls[0].options).toMatchObject({ elo: 1500, movetimeMs: 100 });
    expect(engine.calls[0].fen).toBe(START_FEN);
  });

  it('accepts a 4-field position key as the start', async () => {
    const s = new SparringSession(new FakeChessEngine());
    await s.start(cfg({ startFen: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq -', userSide: 'b' }));
    expect(s.getState().phase).toBe('your-turn');
    expect(s.getState().fen).toContain('4P3');
  });

  it('starts from the middle of a line and lets the engine move first if it is its turn', async () => {
    const engine = scripted(['e7e5']);
    const s = new SparringSession(engine);
    await s.start(cfg({ startFen: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1', userSide: 'w', lead: '1. e4' }));
    expect(s.getState().moves[0].san).toBe('e5');
    expect(s.getState().config?.lead).toBe('1. e4');
    expect(s.getState().phase).toBe('your-turn');
  });

  it('reports an invalid start position as an error', async () => {
    const s = new SparringSession(new FakeChessEngine());
    await s.start(cfg({ startFen: 'not a fen' }));
    expect(s.getState().phase).toBe('error');
  });

  it('reports an engine that cannot start', async () => {
    const s = new SparringSession(new FakeChessEngine({ failInit: new Error('no wasm') }));
    await s.start(cfg());
    expect(s.getState()).toMatchObject({ phase: 'error', error: 'no wasm' });
  });

  it('is over at once if the start position is already decided', async () => {
    const stalemate = new SparringSession(new FakeChessEngine());
    await stalemate.start(cfg({ startFen: '7k/5Q2/6K1/8/8/8/8/8 b - - 0 1', userSide: 'b' }));
    expect(stalemate.getState()).toMatchObject({ phase: 'over', result: { kind: 'draw', reason: 'stalemate' } });
    const bare = new SparringSession(new FakeChessEngine());
    await bare.start(cfg({ startFen: '8/8/8/4k3/8/8/4K3/8 w - - 0 1' }));
    expect(bare.getState().result).toEqual({ kind: 'draw', reason: 'insufficient-material' });
  });
});

describe('playing moves', () => {
  it('plays your move, then the engine replies, then waits for you again', async () => {
    const engine = scripted(['e7e5']);
    const s = new SparringSession(engine);
    await s.start(cfg());
    expect(s.userMove('e2', 'e4')).toBe(true);
    expect(s.getState().phase).toBe('engine-turn');
    await settle();
    const st = s.getState();
    expect(st.phase).toBe('your-turn');
    expect(st.moves.map((m) => `${m.by}:${m.san}`)).toEqual(['you:e4', 'engine:e5']);
    expect(st.moves[0]).toMatchObject({ ply: 1, uci: 'e2e4', fenBefore: START_FEN });
    expect(st.moves[1].fenBefore).toBe(st.moves[0].fenAfter);
    expect(engine.calls[0].fen).toBe(st.moves[0].fenAfter);
  });

  it('refuses illegal moves and moves out of turn, leaving the state untouched', async () => {
    const s = new SparringSession(scripted(['e7e5']));
    expect(s.userMove('e2', 'e4')).toBe(false); // not started
    await s.start(cfg());
    const before = s.getState();
    expect(s.userMove('e2', 'e5')).toBe(false);
    expect(s.userMove('e7', 'e5')).toBe(false); // opponent's pawn
    expect(s.getState()).toBe(before);
    expect(s.userMove('e2', 'e4')).toBe(true);
    expect(s.userMove('d2', 'd4')).toBe(false); // engine is thinking
  });

  it('handles castling by dropping the king on its rook, and en passant', async () => {
    const s = new SparringSession(scripted(['a7a6', 'a6a5']));
    await s.start(cfg({ startFen: 'r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1' }));
    expect(s.userMove('e1', 'h1')).toBe(true);
    await settle();
    expect(s.getState().moves[0].san).toBe('O-O');

    const ep = new SparringSession(scripted(['d7d5']));
    await ep.start(cfg({ startFen: 'rnbqkbnr/ppp1pppp/8/3pP3/8/8/PPPP1PPP/RNBQKBNR w KQkq d6 0 3' }));
    expect(ep.userMove('e5', 'd6')).toBe(true);
    expect(ep.getState().moves[0].san).toBe('exd6');
    expect(ep.getState().fen).not.toContain('3pP3');
  });

  it('promotes when a promotion piece is given', async () => {
    const s = new SparringSession(scripted(['h8g8']));
    await s.start(cfg({ startFen: '7k/P7/8/8/8/8/8/K7 w - - 0 1' }));
    expect(s.userMove('a7', 'a8', 'n')).toBe(true);
    expect(s.getState().moves[0].uci).toBe('a7a8n');
  });
});

describe('game ending', () => {
  it('ends in checkmate when you mate', async () => {
    const engine = new FakeChessEngine();
    const s = new SparringSession(engine);
    await s.start(cfg({ startFen: 'rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq g3 0 2', userSide: 'b' }));
    expect(s.userMove('d8', 'h4')).toBe(true);
    await settle();
    expect(s.getState()).toMatchObject({ phase: 'over', result: { kind: 'checkmate', winner: 'b' } });
    expect(engine.calls).toHaveLength(0);
    expect(s.userMove('a7', 'a6')).toBe(false);
  });

  it('ends in checkmate when the engine mates you', async () => {
    const s = new SparringSession(scripted(['d8h4']));
    await s.start(cfg({ startFen: 'rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR w KQkq - 0 2' }));
    s.userMove('g2', 'g4');
    await settle();
    expect(s.getState().result).toEqual({ kind: 'checkmate', winner: 'b' });
    expect(s.getState().phase).toBe('over');
  });

  it('draws by threefold repetition', async () => {
    const s = new SparringSession(scripted(['g8f6', 'f6g8', 'g8f6', 'f6g8']));
    await s.start(cfg());
    for (const [from, to] of [['g1', 'f3'], ['f3', 'g1'], ['g1', 'f3'], ['f3', 'g1']]) {
      expect(s.userMove(from, to)).toBe(true);
      await settle();
    }
    expect(s.getState()).toMatchObject({ phase: 'over', result: { kind: 'draw', reason: 'repetition' } });
  });

  it('draws by the fifty-move rule', async () => {
    const s = new SparringSession(scripted(['h8g8']));
    await s.start(cfg({ startFen: '7k/8/8/8/8/8/8/KR6 w - - 99 80' }));
    s.userMove('b1', 'c1');
    await settle();
    expect(s.getState().result).toEqual({ kind: 'draw', reason: 'fifty-move' });
  });

  it('shows the verdict on the eval bar once the game is decided', async () => {
    const s = new SparringSession(new FakeChessEngine());
    await s.start(cfg({ startFen: 'rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq g3 0 2', userSide: 'b' }));
    s.userMove('d8', 'h4');
    expect(evalForDisplay(s.getState())).toEqual({ kind: 'mate', value: -1 });
    const draw = new SparringSession(new FakeChessEngine());
    await draw.start(cfg({ startFen: '8/8/8/4k3/8/8/4K3/8 w - - 0 1' }));
    expect(evalForDisplay(draw.getState())).toEqual({ kind: 'cp', value: 0 });
    expect(evalForDisplay({ ...draw.getState(), result: null, evalWhite: { kind: 'cp', value: 12 } })).toEqual({ kind: 'cp', value: 12 });
  });
});

describe('resigning', () => {
  it('gives the win to the engine and cancels a search in flight', async () => {
    const engine = new FakeChessEngine({ manual: true });
    const s = new SparringSession(engine);
    await s.start(cfg());
    s.userMove('e2', 'e4');
    await settle();
    expect(engine.pendingCount).toBe(1);
    s.resign();
    await settle();
    expect(s.getState()).toMatchObject({ phase: 'over', result: { kind: 'resigned', winner: 'b' } });
    expect(engine.aborted).toBe(1);
    expect(s.getState().moves).toHaveLength(1);
  });

  it('does nothing before a game or after it ended', async () => {
    const s = new SparringSession(new FakeChessEngine());
    s.resign();
    expect(s.getState().phase).toBe('idle');
    await s.start(cfg({ startFen: '8/8/8/4k3/8/8/4K3/8 w - - 0 1' }));
    s.resign();
    expect(s.getState().result?.kind).toBe('draw');
  });
});

describe('changing Elo and restarting mid-search', () => {
  it('cancels the running search and re-asks at the new Elo, applying exactly one reply', async () => {
    const engine = new FakeChessEngine({ manual: true, pick: () => 'e7e5' });
    const s = new SparringSession(engine);
    await s.start(cfg());
    s.userMove('e2', 'e4');
    await settle();
    expect(engine.calls.map((c) => c.options.elo)).toEqual([1500]);

    s.setElo(2200);
    await settle();
    expect(engine.aborted).toBe(1);
    expect(engine.calls.map((c) => c.options.elo)).toEqual([1500, 2200]);
    expect(s.getState().config?.elo).toBe(2200);
    expect(s.getState().phase).toBe('engine-turn');

    engine.resolveNext();
    await settle();
    expect(s.getState().moves.map((m) => m.san)).toEqual(['e4', 'e5']);
    expect(s.getState().phase).toBe('your-turn');
  });

  it('just remembers the new Elo when it is your turn, and uses it for the next engine move', async () => {
    const engine = scripted(['e7e5']);
    const s = new SparringSession(engine);
    await s.start(cfg());
    s.setElo(1800);
    expect(s.getState().phase).toBe('your-turn');
    s.userMove('e2', 'e4');
    await settle();
    expect(engine.calls[0].options.elo).toBe(1800);
  });

  it('restarting cancels the search and a late reply can never touch the new game', async () => {
    const engine = new FakeChessEngine({ manual: true, pick: () => 'e7e5' });
    const s = new SparringSession(engine);
    await s.start(cfg());
    s.userMove('e2', 'e4');
    await settle();
    const restarted = s.restart();
    await settle();
    await restarted;
    expect(engine.aborted).toBe(1);
    expect(s.getState()).toMatchObject({ phase: 'your-turn', moves: [] });
    engine.resolveNext(); // nothing pending: the old search is gone
    await settle();
    expect(s.getState().moves).toEqual([]);
  });

  it('survives restarting before the first engine answer when the engine opens', async () => {
    const engine = new FakeChessEngine({ manual: true, pick: () => 'e2e4' });
    const s = new SparringSession(engine);
    const first = s.start(cfg({ userSide: 'b' }));
    await settle();
    const second = s.start(cfg({ userSide: 'b' }));
    await settle();
    engine.resolveNext();
    await Promise.all([first, second]);
    expect(s.getState().moves.map((m) => m.san)).toEqual(['e4']);
    expect(s.getState().phase).toBe('your-turn');
  });
});

describe('live evaluation', () => {
  const evalCfg = (over: Partial<SparringConfig> = {}) => cfg({ evalMovetimeMs: 250, ...over });

  it('analyses your position at full strength while you think, and shows it from White\'s side', async () => {
    const engine = new FakeChessEngine({ score: () => ({ kind: 'cp', value: 35 }) });
    const s = new SparringSession(engine);
    await s.start(evalCfg());
    await settle();
    expect(engine.calls).toHaveLength(1);
    expect(engine.calls[0].options.elo).toBeUndefined();
    expect(engine.calls[0].options.movetimeMs).toBe(250);
    expect(s.getState().evalWhite).toEqual({ kind: 'cp', value: 35 });
    expect(s.getState().phase).toBe('your-turn');
  });

  it('flips the score when Black is to move', async () => {
    const engine = new FakeChessEngine({ score: () => ({ kind: 'cp', value: 35 }), pick: () => 'e2e4' });
    const s = new SparringSession(engine);
    await s.start(evalCfg({ userSide: 'b' }));
    await settle();
    expect(s.getState().evalWhite).toEqual({ kind: 'cp', value: -35 });
  });

  it('does not use the strength-limited reply\'s own score', async () => {
    const engine = new FakeChessEngine({ score: (fen) => (fen.includes(' b ') ? { kind: 'cp', value: 999 } : { kind: 'cp', value: 10 }), pick: () => 'e7e5' });
    const s = new SparringSession(engine);
    await s.start(evalCfg());
    await settle();
    s.userMove('e2', 'e4');
    await settle();
    // After the engine's e5 it is White's turn again: the shown eval is the new analysis (+10), never the 999.
    expect(s.getState().evalWhite).toEqual({ kind: 'cp', value: 10 });
  });

  it('cancels the analysis the moment you move', async () => {
    const engine = new FakeChessEngine({ manual: true });
    const s = new SparringSession(engine);
    await s.start(evalCfg());
    await settle();
    expect(engine.pendingCount).toBe(1); // the analysis
    s.userMove('e2', 'e4');
    await settle();
    expect(engine.aborted).toBe(1);
    expect(engine.pendingCount).toBe(1); // now the engine's reply
    engine.resolveNext();
    await settle();
    expect(s.getState().moves).toHaveLength(2);
  });

  it('ignores an analysis that fails, and one that finishes after a reset', async () => {
    const failing = new FakeChessEngine({ score: () => { throw new Error('boom'); } });
    const a = new SparringSession(failing);
    await a.start(evalCfg());
    await settle();
    expect(a.getState().phase).toBe('your-turn');
    expect(a.getState().evalWhite).toBeNull();

    const slow = new FakeChessEngine({ manual: true });
    const b = new SparringSession(slow);
    await b.start(evalCfg());
    await settle();
    b.reset();
    slow.resolveNext();
    await settle();
    expect(b.getState().evalWhite).toBeNull();
    expect(b.getState().phase).toBe('idle');
  });

  it('does nothing when no eval think time is configured', async () => {
    const engine = new FakeChessEngine();
    const s = new SparringSession(engine);
    await s.start(cfg());
    await settle();
    expect(engine.calls).toHaveLength(0);
  });
});

describe('reset', () => {
  it('abandons the game, cancels a search in flight and returns to idle', async () => {
    const engine = new FakeChessEngine({ manual: true });
    const s = new SparringSession(engine);
    await s.start(cfg());
    s.userMove('e2', 'e4');
    await settle();
    s.reset();
    await settle();
    expect(s.getState()).toMatchObject({ phase: 'idle', moves: [], config: null });
    expect(engine.aborted).toBe(1);
    expect(s.userMove('d2', 'd4')).toBe(false);
    await s.start(cfg());
    expect(s.getState().phase).toBe('your-turn');
  });
});

describe('engine trouble', () => {
  it('turns an engine failure into an error state, and retry asks again', async () => {
    let fail = true;
    const engine = new FakeChessEngine({
      pick: () => {
        if (fail) throw new Error('engine crashed');
        return 'e7e5';
      },
    });
    const s = new SparringSession(engine);
    await s.start(cfg());
    s.userMove('e2', 'e4');
    await settle();
    expect(s.getState()).toMatchObject({ phase: 'error', error: 'engine crashed' });
    expect(s.getState().moves).toHaveLength(1);
    fail = false;
    await s.retry();
    expect(s.getState().phase).toBe('your-turn');
    expect(s.getState().moves.map((m) => m.san)).toEqual(['e4', 'e5']);
  });

  it('reports an illegal engine move and a missing move', async () => {
    const illegal = new SparringSession(scripted(['e2e5']));
    await illegal.start(cfg());
    illegal.userMove('d2', 'd4');
    await settle();
    expect(illegal.getState().phase).toBe('error');
    expect(illegal.getState().error).toContain('illegal');

    const none = new SparringSession(scripted([]));
    await none.start(cfg());
    none.userMove('d2', 'd4');
    await settle();
    expect(none.getState().phase).toBe('error');
  });
});

describe('subscriptions and disposal', () => {
  it('notifies listeners of each change until they unsubscribe', async () => {
    const s = new SparringSession(new FakeChessEngine());
    const seen: string[] = [];
    const off = s.subscribe((st: SparringState) => seen.push(st.phase));
    await s.start(cfg());
    expect(seen).toEqual(['starting', 'your-turn']);
    off();
    s.userMove('e2', 'e4');
    expect(seen).toHaveLength(2);
  });

  it('dispose aborts the search, disposes the engine and silences everything', async () => {
    const engine = new FakeChessEngine({ manual: true });
    const s = new SparringSession(engine);
    await s.start(cfg());
    s.userMove('e2', 'e4');
    await settle();
    const seen: string[] = [];
    s.subscribe((st) => seen.push(st.phase));
    await s.dispose();
    await s.dispose();
    await settle();
    expect(engine.disposeCount).toBe(1);
    expect(engine.aborted).toBeGreaterThanOrEqual(1);
    expect(seen).toEqual([]);
    expect(s.userMove('d2', 'd4')).toBe(false);
    await s.start(cfg());
    expect(engine.initCount).toBe(1);
  });
});
```

## File: src/domain/sparring.ts
```typescript
import { Chess } from 'chess.js';
import type { Square } from 'chess.js';
import { isAbortError, scoreToWhite } from './engine';
import type { ChessEngine, EngineScore } from './engine';
import { fullFenFromKey, toPositionKey } from './fen';
import { resolveUserMove } from './moves';
import type { PromotionPiece } from './moves';
import type { Side } from './types';

export interface SparringConfig {
  /** Where the game starts: a full FEN or a 4-field position key. */
  startFen: string;
  userSide: Side;
  elo: number;
  movetimeMs: number;
  /**
   * Think time for the evaluation shown on the eval bar. While it is your turn the engine analyses the position at
   * full strength (a strength-limited engine reports unreliable scores). Omit to leave the bar alone.
   */
  evalMovetimeMs?: number;
  /** Moves already played to reach `startFen` (for display only, e.g. "1. e4 e5 2. Nf3"). */
  lead?: string;
}

export interface SparringMove {
  ply: number;
  by: 'you' | 'engine';
  san: string;
  uci: string;
  /** Full FEN before and after, so the game can be reviewed move by move. */
  fenBefore: string;
  fenAfter: string;
}

export type DrawReason = 'repetition' | 'fifty-move' | 'insufficient-material' | 'stalemate' | 'other';

export type GameResult =
  | { kind: 'checkmate'; winner: Side }
  | { kind: 'resigned'; winner: Side }
  | { kind: 'draw'; reason: DrawReason };

export type SparringPhase = 'idle' | 'starting' | 'engine-turn' | 'your-turn' | 'over' | 'error';

export interface SparringState {
  phase: SparringPhase;
  config: SparringConfig | null;
  /** Current position, full FEN. */
  fen: string;
  moves: readonly SparringMove[];
  /** Latest engine evaluation, from White's point of view. */
  evalWhite: EngineScore | null;
  result: GameResult | null;
  error: string | null;
  lastMove: { from: string; to: string } | null;
}

export const IDLE_STATE: SparringState = {
  phase: 'idle',
  config: null,
  fen: '',
  moves: [],
  evalWhite: null,
  result: null,
  error: null,
  lastMove: null,
};

type Listener = (state: SparringState) => void;

function resultOf(chess: Chess): GameResult | null {
  if (chess.isCheckmate()) return { kind: 'checkmate', winner: chess.turn() === 'w' ? 'b' : 'w' };
  if (chess.isStalemate()) return { kind: 'draw', reason: 'stalemate' };
  if (chess.isInsufficientMaterial()) return { kind: 'draw', reason: 'insufficient-material' };
  if (chess.isThreefoldRepetition()) return { kind: 'draw', reason: 'repetition' };
  if (chess.isDrawByFiftyMoves()) return { kind: 'draw', reason: 'fifty-move' };
  if (chess.isDraw()) return { kind: 'draw', reason: 'other' };
  return null;
}

/** What the eval bar should show: the last evaluation, or a fixed verdict once the game is decided. */
export function evalForDisplay(state: SparringState): EngineScore | null {
  const r = state.result;
  if (!r) return state.evalWhite;
  if (r.kind === 'draw') return { kind: 'cp', value: 0 };
  return { kind: 'mate', value: r.winner === 'w' ? 1 : -1 };
}

/**
 * The sparring game as a state machine. It owns one chess.js game and talks to a `ChessEngine`; it has no
 * timers and no browser APIs, so tests drive it with `FakeChessEngine` and plain `await`s.
 *
 *   idle → starting → your-turn ⇄ engine-turn → over            (error from any engine call; retry() resumes)
 *
 * Every engine call gets its own AbortController. Changing the Elo, restarting, resigning or disposing aborts the
 * call in flight, and a generation counter makes sure a late answer can never touch the new game.
 */
export class SparringSession {
  private state: SparringState = IDLE_STATE;
  private chess: Chess | null = null;
  private generation = 0;
  private search: AbortController | null = null;
  private evalSearch: AbortController | null = null;
  private readonly listeners = new Set<Listener>();
  private disposed = false;

  constructor(private readonly engine: ChessEngine) {}

  getState(): SparringState {
    return this.state;
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Begin a new game. Resolves once it is your turn, or the engine has replied, or the game ended. */
  async start(config: SparringConfig): Promise<void> {
    if (this.disposed) return;
    const gen = this.beginGeneration();
    const fen = config.startFen.split(' ').length === 4 ? fullFenFromKey(config.startFen) : config.startFen;
    let chess: Chess;
    try {
      chess = new Chess(fen);
    } catch {
      this.set({ ...IDLE_STATE, phase: 'error', config, error: 'That start position is not valid.' });
      return;
    }
    this.chess = chess;
    this.set({ ...IDLE_STATE, phase: 'starting', config: { ...config, startFen: fen }, fen });

    try {
      await this.engine.init();
    } catch (e) {
      if (gen === this.generation) this.fail(e, 'The chess engine could not start.');
      return;
    }
    if (gen !== this.generation) return;

    const finished = resultOf(chess);
    if (finished) {
      this.set({ ...this.state, phase: 'over', result: finished });
      return;
    }
    await this.advance(gen);
  }

  /** Play your move. Returns false, changing nothing, if it is not your turn or the move is illegal. */
  userMove(from: string, to: string, promotion?: PromotionPiece): boolean {
    const chess = this.chess;
    if (!chess || this.state.phase !== 'your-turn' || this.disposed) return false;
    const resolved = resolveUserMove(toPositionKey(chess.fen()), from, to, { promotion });
    if (!resolved) return false;
    const gen = this.generation;
    this.evalSearch?.abort();
    this.apply(chess, resolved.san, 'you');
    void this.advance(gen);
    return true;
  }

  /** Change the engine's strength. If it is thinking, that search is cancelled and redone at the new strength. */
  setElo(elo: number): void {
    const config = this.state.config;
    if (!config || this.disposed || elo === config.elo) return;
    this.state = { ...this.state, config: { ...config, elo } };
    if (this.state.phase === 'engine-turn') {
      const gen = this.beginGeneration();
      this.notify();
      void this.runEngineTurn(gen);
    } else {
      this.notify();
    }
  }

  resign(): void {
    if (this.disposed || !this.chess) return;
    const { phase, config } = this.state;
    if (!config || phase === 'over' || phase === 'idle' || phase === 'error') return;
    this.beginGeneration();
    this.set({ ...this.state, phase: 'over', result: { kind: 'resigned', winner: config.userSide === 'w' ? 'b' : 'w' } });
  }

  /** Abandon the game and go back to the setup screen. */
  reset(): void {
    if (this.disposed) return;
    this.beginGeneration();
    this.chess = null;
    this.set(IDLE_STATE);
  }

  /** Same settings, fresh game. */
  async restart(): Promise<void> {
    const config = this.state.config;
    if (config) await this.start(config);
  }

  /** After an engine error: try the engine's turn again. */
  async retry(): Promise<void> {
    if (this.state.phase !== 'error' || !this.chess || this.disposed) return;
    const gen = this.beginGeneration();
    this.set({ ...this.state, phase: 'starting', error: null });
    try {
      await this.engine.init();
    } catch (e) {
      if (gen === this.generation) this.fail(e, 'The chess engine could not start.');
      return;
    }
    if (gen === this.generation) await this.advance(gen);
  }

  async dispose(): Promise<void> {
    if (this.disposed) return;
    this.disposed = true;
    this.beginGeneration();
    this.listeners.clear();
    await this.engine.dispose();
  }

  // ---- internals ----

  private beginGeneration(): number {
    this.search?.abort();
    this.search = null;
    this.evalSearch?.abort();
    this.evalSearch = null;
    return ++this.generation;
  }

  private set(next: SparringState): void {
    this.state = next;
    this.notify();
  }

  private notify(): void {
    for (const l of [...this.listeners]) l(this.state);
  }

  private fail(error: unknown, fallback: string): void {
    const message = error instanceof Error && error.message ? error.message : fallback;
    this.set({ ...this.state, phase: 'error', error: message });
  }

  /** Decide whose turn it is and, if it is the engine's, play it. */
  private async advance(gen: number): Promise<void> {
    const chess = this.chess;
    const config = this.state.config;
    if (!chess || !config || gen !== this.generation) return;
    const finished = resultOf(chess);
    if (finished) {
      this.set({ ...this.state, phase: 'over', result: finished });
      return;
    }
    if (chess.turn() === config.userSide) {
      this.set({ ...this.state, phase: 'your-turn' });
      void this.updateEval(gen);
      return;
    }
    this.set({ ...this.state, phase: 'engine-turn' });
    await this.runEngineTurn(gen);
  }

  private async runEngineTurn(gen: number): Promise<void> {
    const chess = this.chess;
    const config = this.state.config;
    if (!chess || !config) return;
    const fen = chess.fen();
    const controller = new AbortController();
    this.search = controller;
    let reply;
    try {
      reply = await this.engine.getBestMove(fen, { elo: config.elo, movetimeMs: config.movetimeMs, signal: controller.signal });
    } catch (e) {
      if (gen !== this.generation || isAbortError(e)) return;
      this.fail(e, 'The chess engine stopped answering.');
      return;
    }
    if (gen !== this.generation) return;
    this.search = null;

    const evalWhite = this.state.evalWhite; // the limited-strength search's own score is not shown; see updateEval
    if (!reply.bestMove) {
      this.set({ ...this.state, evalWhite, phase: 'error', error: 'The engine had no move to play.' });
      return;
    }
    const from = reply.bestMove.slice(0, 2) as Square;
    const to = reply.bestMove.slice(2, 4) as Square;
    let san: string;
    try {
      san = chess.move({ from, to, promotion: reply.bestMove[4] }).san;
      chess.undo();
    } catch {
      this.set({ ...this.state, evalWhite, phase: 'error', error: `The engine suggested an illegal move (${reply.bestMove}).` });
      return;
    }
    this.apply(chess, san, 'engine', evalWhite);
    await this.advance(gen);
  }

  /** Refresh the eval bar with a full-strength look at the position while you think. Advisory: failures are ignored. */
  private async updateEval(gen: number): Promise<void> {
    const chess = this.chess;
    const ms = this.state.config?.evalMovetimeMs;
    if (!chess || !ms) return;
    const fen = chess.fen();
    const controller = new AbortController();
    this.evalSearch = controller;
    try {
      const reply = await this.engine.getBestMove(fen, { movetimeMs: ms, signal: controller.signal });
      if (gen !== this.generation || controller.signal.aborted || !reply.score) return;
      this.set({ ...this.state, evalWhite: scoreToWhite(reply.score, chess.turn()) });
    } catch {
      // The bar just keeps its last value.
    } finally {
      if (this.evalSearch === controller) this.evalSearch = null;
    }
  }

  private apply(chess: Chess, san: string, by: 'you' | 'engine', evalWhite: EngineScore | null = this.state.evalWhite): void {
    const fenBefore = chess.fen();
    const move = chess.move(san);
    const record: SparringMove = {
      ply: this.state.moves.length + 1,
      by,
      san: move.san,
      uci: move.lan,
      fenBefore,
      fenAfter: chess.fen(),
    };
    this.set({
      ...this.state,
      fen: chess.fen(),
      moves: [...this.state.moves, record],
      evalWhite,
      lastMove: { from: move.from, to: move.to },
      error: null,
    });
  }
}
```

## File: src/domain/sparringText.test.ts
```typescript
import { describe, expect, it } from 'vitest';
import { START_FEN } from './fen';
import type { SparringMove } from './sparring';
import { describeResult, eloLabel, labelMoves } from './sparringText';

const mv = (san: string, by: 'you' | 'engine', ply: number): SparringMove => ({ ply, by, san, uci: '', fenBefore: '', fenAfter: '' });

describe('labelMoves', () => {
  it('numbers White moves and leaves Black replies bare', () => {
    const l = labelMoves(START_FEN, [mv('e4', 'you', 1), mv('e5', 'engine', 2), mv('Nf3', 'you', 3)]);
    expect(l.map((x) => x.number)).toEqual(['1.', '', '2.']);
    expect(l.map((x) => x.by)).toEqual(['you', 'engine', 'you']);
  });

  it('starts with "12..." when the game begins with Black to move, from the FEN\'s move number', () => {
    const l = labelMoves('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 12', [mv('e5', 'engine', 1), mv('Nf3', 'you', 2), mv('Nc6', 'engine', 3)]);
    expect(l.map((x) => x.number)).toEqual(['12...', '13.', '']);
  });

  it('copes with a 4-field key and an empty game', () => {
    expect(labelMoves('8/8/8/8/8/8/8/8 w - -', [mv('Ka2', 'you', 1)])[0].number).toBe('1.');
    expect(labelMoves(START_FEN, [])).toEqual([]);
  });
});

describe('describeResult', () => {
  it('speaks from your point of view', () => {
    expect(describeResult({ kind: 'checkmate', winner: 'w' }, 'w')).toBe('You won by checkmate');
    expect(describeResult({ kind: 'checkmate', winner: 'w' }, 'b')).toBe('The engine won by checkmate');
    expect(describeResult({ kind: 'resigned', winner: 'b' }, 'w')).toBe('You resigned');
    expect(describeResult({ kind: 'draw', reason: 'repetition' }, 'w')).toBe('Draw by repetition');
    expect(describeResult({ kind: 'draw', reason: 'stalemate' }, 'b')).toBe('Draw by stalemate');
    expect(describeResult({ kind: 'draw', reason: 'fifty-move' }, 'b')).toContain('fifty');
    expect(describeResult({ kind: 'draw', reason: 'insufficient-material' }, 'b')).toContain('material');
    expect(describeResult({ kind: 'draw', reason: 'other' }, 'b')).toBe('Draw');
  });

  it('labels Elo bands in increasing order', () => {
    expect([1320, 1600, 2000, 2400, 3000].map(eloLabel)).toEqual(['Beginner', 'Club player', 'Strong club player', 'Master', 'Grandmaster']);
  });
});
```

## File: src/domain/sparringText.ts
```typescript
import type { GameResult, SparringMove } from './sparring';
import type { Side } from './types';

export interface MoveLabel {
  /** "12." before a White move, "12..." before a Black move that opens a line, "" otherwise. */
  number: string;
  san: string;
  by: SparringMove['by'];
}

/** Number the moves of a game from its start position (which may be mid-game, with Black to move). */
export function labelMoves(startFen: string, moves: readonly SparringMove[]): MoveLabel[] {
  const parts = startFen.split(' ');
  let moveNo = Number.parseInt(parts[5] ?? '1', 10);
  if (!Number.isFinite(moveNo) || moveNo < 1) moveNo = 1;
  let white = parts[1] !== 'b';
  return moves.map((m, i) => {
    const number = white ? `${moveNo}.` : i === 0 ? `${moveNo}...` : '';
    const label = { number, san: m.san, by: m.by };
    if (!white) moveNo++;
    white = !white;
    return label;
  });
}

export function describeResult(result: GameResult, userSide: Side): string {
  if (result.kind === 'draw') {
    switch (result.reason) {
      case 'stalemate':
        return 'Draw by stalemate';
      case 'repetition':
        return 'Draw by repetition';
      case 'fifty-move':
        return 'Draw by the fifty-move rule';
      case 'insufficient-material':
        return 'Draw: not enough material to mate';
      default:
        return 'Draw';
    }
  }
  const youWon = result.winner === userSide;
  if (result.kind === 'resigned') return youWon ? 'The engine resigned' : 'You resigned';
  return youWon ? 'You won by checkmate' : 'The engine won by checkmate';
}

/** Rough label for an Elo, to make the slider mean something. */
export function eloLabel(elo: number): string {
  if (elo < 1500) return 'Beginner';
  if (elo < 1800) return 'Club player';
  if (elo < 2200) return 'Strong club player';
  if (elo < 2600) return 'Master';
  return 'Grandmaster';
}
```

## File: src/domain/stats.test.ts
```typescript
import { describe, expect, it } from 'vitest';
import { START_KEY } from './fen';
import { parsePgn } from './pgn';
import { userPositions } from './repertoire';
import { fsrsScheduler as scheduler } from './fsrs';
import { DAY_MS } from './scheduler';
import { computeStats } from './stats';
import type { AttemptRecord, CardMap } from './types';

const NOW = new Date(2026, 0, 10, 9).getTime();
const parsed = parsePgn('1. e4 e5 2. Nf3 Nc6 3. Bb5', 'w', 'T');
if (!parsed.ok) throw new Error('fixture');
const rep = parsed.value;
const [k1, k2, k3] = userPositions(rep);

const reviewed = (key: string) => scheduler.review(scheduler.newCard(key, NOW), 'good', NOW);

const attempt = (positionKey: string, firstTry: boolean, at = NOW): AttemptRecord => ({ at, positionKey, firstTry });

describe('computeStats', () => {
  it('counts everything as new and due with no progress', () => {
    const s = computeStats(rep, {}, [], NOW, scheduler);
    expect(s).toMatchObject({ totalPositions: 3, dueToday: 3, accuracy: null, currentStreak: 0, bestStreak: 0 });
    expect(s.mastery).toEqual({ new: 3, learning: 0, mastered: 0 });
  });

  it('splits mastery and excludes future cards from due today', () => {
    const cards: CardMap = {
      [k1]: { ...reviewed(k1), stability: 30, dueAt: NOW + 30 * DAY_MS },
      [k2]: { ...reviewed(k2), dueAt: NOW + 2 * DAY_MS },
    };
    const s = computeStats(rep, cards, [], NOW, scheduler);
    expect(s.mastery).toEqual({ new: 1, learning: 1, mastered: 1 });
    expect(s.dueToday).toBe(1);
    expect(k3).toBeDefined();
  });

  it('counts a card due later today as due today', () => {
    const cards: CardMap = { [k1]: { ...reviewed(k1), dueAt: NOW + 60_000 } };
    expect(computeStats(rep, cards, [], NOW, scheduler).dueToday).toBe(3);
  });

  it('computes accuracy and streaks over first-try results', () => {
    const attempts = [attempt(k1, true), attempt(k2, true), attempt(k3, false), attempt(k1, true), attempt(k2, true), attempt(k3, true)];
    const s = computeStats(rep, {}, attempts, NOW, scheduler);
    expect(s.accuracy).toBeCloseTo(5 / 6);
    expect(s.bestStreak).toBe(3);
    expect(s.currentStreak).toBe(3);
  });

  it('ignores attempts from other repertoires', () => {
    expect(computeStats(rep, {}, [attempt(START_KEY.replace('w', 'b'), true)], NOW, scheduler).accuracy).toBeNull();
  });
});
```

## File: src/domain/stats.ts
```typescript
import { userPositions } from './repertoire';
import { endOfLocalDay } from './scheduler';
import type { IScheduler } from './scheduler';
import type { AttemptRecord, CardMap, Mastery, Repertoire } from './types';

export interface DrillStats {
  totalPositions: number;
  dueToday: number;
  mastery: Record<Mastery, number>;
  /** First-try-correct share of recorded attempts for this repertoire, 0..1, or null with no attempts. */
  accuracy: number | null;
  currentStreak: number;
  bestStreak: number;
}

export function computeStats(
  rep: Repertoire,
  cards: CardMap,
  attempts: readonly AttemptRecord[],
  now: number,
  scheduler: IScheduler,
): DrillStats {
  const keys = userPositions(rep);
  const mastery: Record<Mastery, number> = { new: 0, learning: 0, mastered: 0 };
  let dueToday = 0;
  const endOfToday = endOfLocalDay(now);
  for (const key of keys) {
    mastery[scheduler.masteryOf(cards[key])]++;
    if (scheduler.isDue(cards[key], endOfToday)) dueToday++;
  }

  const own = new Set(keys);
  const mine = attempts.filter((a) => own.has(a.positionKey));
  let current = 0;
  let best = 0;
  for (const a of mine) {
    current = a.firstTry ? current + 1 : 0;
    best = Math.max(best, current);
  }
  const correct = mine.filter((a) => a.firstTry).length;
  return {
    totalPositions: keys.length,
    dueToday,
    mastery,
    accuracy: mine.length === 0 ? null : correct / mine.length,
    currentStreak: current,
    bestStreak: best,
  };
}
```

## File: src/domain/types.ts
```typescript
/** Normalised FEN: board, side to move, castling rights, en passant square (only when an ep capture is legal). */
export type PositionKey = string;

export type Side = 'w' | 'b';

export interface RepertoireNode {
  fen: PositionKey;
  san: string;
  uci: string;
  comment?: string;
  nextFen: PositionKey;
}

export interface Repertoire {
  id: string;
  name: string;
  side: Side;
  startFen: PositionKey;
  movesByFen: Record<PositionKey, RepertoireNode[]>;
}

/** Scheduler state for one position. Written and read only through an `IScheduler`. */
export interface CardProgress {
  positionKey: PositionKey;
  /** Days until recall probability falls to 90% (FSRS stability). 0 while the card is new. */
  stability: number;
  /** FSRS difficulty, 1 (easy) to 10 (hard). 0 while the card is new. */
  difficulty: number;
  /** Reviews so far, lapses included. 0 means new. */
  reps: number;
  lapses: number;
  /** Epoch milliseconds of the last review; 0 if never reviewed. */
  lastReviewAt: number;
  /** Epoch milliseconds. */
  dueAt: number;
}

export type Grade = 'again' | 'hard' | 'good';

export type Mastery = 'new' | 'learning' | 'mastered';

export type CardMap = Record<PositionKey, CardProgress>;

export interface AttemptRecord {
  at: number;
  positionKey: PositionKey;
  firstTry: boolean;
}

export type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };

export interface PgnSource {
  id: string;
  name: string;
  side: Side;
  pgn: string;
}
```

## File: src/engine/fakeTransport.ts
```typescript
import type { UciTransport } from './uciEngine';

export interface FakeTransportConfig {
  /** Reply to `uci` with these option lines before `uciok`. */
  options?: string[];
  /** Never answer `uci` (to test the handshake timeout). */
  silent?: boolean;
  /** Searches wait for `finishSearch()`; otherwise `go` answers at once. */
  holdSearches?: boolean;
  /** Never react to `stop` (a hung engine). */
  ignoreStop?: boolean;
  /** `info`/`bestmove` lines for each search, in order; the last entry repeats. */
  searches?: { info?: string[]; bestmove: string }[];
}

/** A scripted UCI engine: records every command and answers the way Stockfish does. */
export class FakeUciTransport implements UciTransport {
  readonly sent: string[] = [];
  terminated = false;
  private listener: ((line: string) => void) | null = null;
  private errorListener: ((message: string) => void) | null = null;
  private searching: { bestmove: string; info: string[] } | null = null;
  private searchIndex = 0;

  constructor(private readonly config: FakeTransportConfig = {}) {}

  onLine(listener: (line: string) => void): void {
    this.listener = listener;
  }

  onError(listener: (message: string) => void): void {
    this.errorListener = listener;
  }

  /** Simulate the worker dying. */
  crash(message: string): void {
    this.errorListener?.(message);
  }

  private emit(line: string): void {
    queueMicrotask(() => this.listener?.(line));
  }

  send(line: string): void {
    this.sent.push(line);
    if (line === 'uci') {
      if (this.config.silent) return;
      for (const o of this.config.options ?? ['option name UCI_Elo type spin default 1320 min 1320 max 3190']) this.emit(o);
      this.emit('uciok');
    } else if (line === 'isready') {
      this.emit('readyok');
    } else if (line.startsWith('go ')) {
      const scripts = this.config.searches ?? [{ info: ['info depth 10 multipv 1 score cp 25 pv e2e4'], bestmove: 'bestmove e2e4' }];
      const script = scripts[Math.min(this.searchIndex++, scripts.length - 1)];
      this.searching = { bestmove: script.bestmove, info: script.info ?? [] };
      if (!this.config.holdSearches) this.finishSearch();
    } else if (line === 'stop') {
      if (this.searching && !this.config.ignoreStop) this.finishSearch();
    }
  }

  /** Emit the search's info lines and bestmove. */
  finishSearch(): void {
    const s = this.searching;
    if (!s) return;
    this.searching = null;
    for (const i of s.info) this.emit(i);
    this.emit(s.bestmove);
  }

  get searchingNow(): boolean {
    return this.searching !== null;
  }

  terminate(): void {
    this.terminated = true;
  }
}
```

## File: src/engine/lazyEngine.test.ts
```typescript
import { describe, expect, it, vi } from 'vitest';
import { FakeChessEngine } from '../domain/fakeEngine';
import { START_FEN } from '../domain/fen';
import { createLazyEngine } from './lazyEngine';

function setup() {
  const fake = new FakeChessEngine();
  const load = vi.fn(async () => ({ createStockfishEngine: () => fake }));
  return { fake, load, engine: createLazyEngine(load) };
}

describe('createLazyEngine', () => {
  it('loads nothing until it is used', () => {
    const { load } = setup();
    expect(load).not.toHaveBeenCalled();
  });

  it('loads once, on init, and delegates to the real engine', async () => {
    const { fake, load, engine } = setup();
    await Promise.all([engine.init(), engine.init()]);
    const move = await engine.getBestMove(START_FEN, { movetimeMs: 10 });
    expect(load).toHaveBeenCalledTimes(1);
    expect(fake.initCount).toBe(2);
    expect(move.bestMove).not.toBeNull();
  });

  it('disposing before use never loads the engine', async () => {
    const { load, engine } = setup();
    await engine.dispose();
    expect(load).not.toHaveBeenCalled();
    await expect(engine.init()).rejects.toThrow();
  });

  it('disposes the real engine once, however often it is called', async () => {
    const { fake, engine } = setup();
    await engine.init();
    await engine.dispose();
    await engine.dispose();
    expect(fake.disposeCount).toBe(1);
  });

  it('surfaces a failed load and tries again on the next use', async () => {
    const fake = new FakeChessEngine();
    let attempts = 0;
    const engine = createLazyEngine(async () => {
      attempts++;
      if (attempts === 1) throw new Error('offline');
      return { createStockfishEngine: () => fake };
    });
    await expect(engine.init()).rejects.toThrow('offline');
    await engine.init();
    expect(attempts).toBe(2);
  });
});
```

## File: src/engine/lazyEngine.ts
```typescript
import type { ChessEngine, EngineMove, EngineOptions } from '../domain/engine';

type Loader = () => Promise<{ createStockfishEngine: () => ChessEngine }>;

/**
 * A `ChessEngine` that fetches the Stockfish module (and so the Worker and WASM) only when it is first needed.
 * Importing this file is free; the heavy code arrives with `init()`.
 */
export function createLazyEngine(load: Loader = () => import('./stockfishEngine')): ChessEngine {
  let inner: Promise<ChessEngine> | null = null;
  let disposed = false;

  const get = (): Promise<ChessEngine> => {
    if (disposed) return Promise.reject(new Error('The engine has been disposed.'));
    inner ??= load()
      .then((m) => m.createStockfishEngine())
      .catch((e: unknown) => {
        inner = null; // a failed download can be retried
        throw e;
      });
    return inner;
  };

  return {
    async init() {
      const engine = await get();
      await engine.init();
    },
    async getBestMove(fen: string, options: EngineOptions): Promise<EngineMove> {
      return (await get()).getBestMove(fen, options);
    },
    async dispose() {
      if (disposed) return;
      disposed = true;
      const started = inner;
      inner = null;
      if (started) await (await started).dispose();
    },
  };
}
```

## File: src/engine/stockfishEngine.ts
```typescript
import engineJsUrl from 'stockfish/bin/stockfish-19-lite-single.js?url';
import engineWasmUrl from 'stockfish/bin/stockfish-19-lite-single.wasm?url';
import type { ChessEngine } from '../domain/engine';
import { UciEngine } from './uciEngine';
import type { UciTransport } from './uciEngine';

/**
 * Talk to Stockfish 19 (lite, single-threaded WASM, about 1.8 MB) running in a Web Worker.
 * The single-threaded build needs no SharedArrayBuffer, so no COOP/COEP headers on any host.
 * Nothing is downloaded until `new Worker` runs, which happens in `UciEngine.init()`.
 */
function createWorkerTransport(): UciTransport {
  // The worker script reads the location of its .wasm from the URL hash.
  const wasm = new URL(engineWasmUrl, location.href).href;
  const worker = new Worker(`${new URL(engineJsUrl, location.href).href}#${encodeURIComponent(wasm)}`);
  return {
    send: (line) => worker.postMessage(line),
    onLine: (listener) => {
      worker.onmessage = (event: MessageEvent<unknown>) => {
        for (const line of String(event.data).split('\n')) if (line) listener(line);
      };
    },
    onError: (listener) => {
      worker.onerror = (event: ErrorEvent) => listener(event.message || 'the engine worker could not be loaded');
    },
    terminate: () => worker.terminate(),
  };
}

export function createStockfishEngine(): ChessEngine {
  return new UciEngine(createWorkerTransport, { hashMb: 32, initTimeoutMs: 45_000 });
}
```

## File: src/engine/uciEngine.test.ts
```typescript
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EngineAbortError } from '../domain/engine';
import { START_FEN } from '../domain/fen';
import { FakeUciTransport } from './fakeTransport';
import { parseBestMove, parseScore, UciEngine } from './uciEngine';

const flush = async () => {
  for (let i = 0; i < 40; i++) await Promise.resolve();
};

function make(config?: ConstructorParameters<typeof FakeUciTransport>[0]) {
  const transport = new FakeUciTransport(config);
  const factory = vi.fn(() => transport);
  return { transport, factory, engine: new UciEngine(factory) };
}

afterEach(() => vi.useRealTimers());

describe('parsers', () => {
  it('reads cp and mate scores of the main line only', () => {
    expect(parseScore('info depth 12 seldepth 15 multipv 1 score cp 34 nodes 1 pv e2e4')).toEqual({ kind: 'cp', value: 34 });
    expect(parseScore('info depth 9 score mate -3 pv a1a2')).toEqual({ kind: 'mate', value: -3 });
    expect(parseScore('info depth 9 score cp 50 lowerbound pv a1a2')).toBeNull();
    expect(parseScore('info depth 9 score cp 50 upperbound pv a1a2')).toBeNull();
    expect(parseScore('info depth 9 multipv 2 score cp 10 pv a1a2')).toBeNull();
    expect(parseScore('info string NNUE evaluation using nn.bin')).toBeNull();
    expect(parseScore('bestmove e2e4')).toBeNull();
  });

  it('reads the best move, treating (none) and 0000 as no move', () => {
    expect(parseBestMove('bestmove e2e4 ponder e7e5')).toBe('e2e4');
    expect(parseBestMove('bestmove e7e8q')).toBe('e7e8q');
    expect(parseBestMove('bestmove (none)')).toBeNull();
    expect(parseBestMove('bestmove 0000')).toBeNull();
  });
});

describe('lazy start and handshake', () => {
  it('does nothing until init is called', () => {
    const { factory } = make();
    expect(factory).not.toHaveBeenCalled();
  });

  it('performs uci → uciok, isready → readyok once, and init is idempotent', async () => {
    const { engine, transport, factory } = make();
    await Promise.all([engine.init(), engine.init()]);
    await engine.init();
    expect(factory).toHaveBeenCalledTimes(1);
    expect(transport.sent).toEqual(['uci', 'isready']);
  });

  it('does not start a search before the handshake is complete', async () => {
    const { engine, transport } = make();
    await engine.getBestMove(START_FEN, { movetimeMs: 50 });
    expect(transport.sent.slice(0, 2)).toEqual(['uci', 'isready']);
    expect(transport.sent.indexOf('uci')).toBeLessThan(transport.sent.findIndex((l) => l.startsWith('go ')));
  });

  it('fails and can retry when the engine never answers', async () => {
    vi.useFakeTimers();
    const silent = new FakeUciTransport({ silent: true });
    const engine = new UciEngine(() => silent, { initTimeoutMs: 1000 });
    const result = engine.init();
    const caught = result.catch((e: Error) => e);
    await vi.advanceTimersByTimeAsync(1001);
    expect(await caught).toBeInstanceOf(Error);
    expect(silent.terminated).toBe(true);
  });
});

describe('searching', () => {
  it('sends position, waits for readyok, then go movetime, and returns the move and score', async () => {
    const { engine, transport } = make({
      searches: [{ info: ['info depth 8 multipv 1 score cp 10 pv d2d4', 'info depth 12 multipv 1 score cp 42 pv e2e4'], bestmove: 'bestmove e2e4 ponder e7e5' }],
    });
    const r = await engine.getBestMove(START_FEN, { movetimeMs: 120 });
    expect(r).toEqual({ bestMove: 'e2e4', score: { kind: 'cp', value: 42 } });
    const i = transport.sent.indexOf(`position fen ${START_FEN}`);
    expect(i).toBeGreaterThan(-1);
    expect(transport.sent[i + 1]).toBe('isready');
    expect(transport.sent[i + 2]).toBe('go movetime 120');
  });

  it('returns a mate score and null when there is no move', async () => {
    const { engine } = make({ searches: [{ info: ['info depth 3 score mate 2 pv a1a2'], bestmove: 'bestmove (none)' }] });
    expect(await engine.getBestMove(START_FEN, { movetimeMs: 10 })).toEqual({ bestMove: null, score: { kind: 'mate', value: 2 } });
  });

  it('returns no score when the engine reported none', async () => {
    const { engine } = make({ searches: [{ bestmove: 'bestmove e2e4' }] });
    expect((await engine.getBestMove(START_FEN, { movetimeMs: 10 })).score).toBeNull();
  });
});

describe('strength', () => {
  const setoptions = (t: FakeUciTransport) => t.sent.filter((l) => l.startsWith('setoption'));

  it('limits strength to the requested Elo, clamped to the range the engine advertises', async () => {
    const { engine, transport } = make({ options: ['option name UCI_Elo type spin default 1320 min 1500 max 2800'] });
    await engine.getBestMove(START_FEN, { movetimeMs: 10, elo: 1000 });
    await engine.getBestMove(START_FEN, { movetimeMs: 10, elo: 9999 });
    await engine.getBestMove(START_FEN, { movetimeMs: 10, elo: 2000 });
    expect(setoptions(transport)).toEqual([
      'setoption name UCI_LimitStrength value true',
      'setoption name UCI_Elo value 1500',
      'setoption name UCI_LimitStrength value true',
      'setoption name UCI_Elo value 2800',
      'setoption name UCI_LimitStrength value true',
      'setoption name UCI_Elo value 2000',
    ]);
  });

  it('only resends options that changed, and goes back to full strength when no Elo is given', async () => {
    const { engine, transport } = make();
    await engine.getBestMove(START_FEN, { movetimeMs: 10, elo: 1800 });
    await engine.getBestMove(START_FEN, { movetimeMs: 10, elo: 1800 });
    expect(setoptions(transport)).toHaveLength(2);
    await engine.getBestMove(START_FEN, { movetimeMs: 10 });
    expect(setoptions(transport).slice(2)).toEqual(['setoption name UCI_LimitStrength value false']);
  });

  it('sets the option before the position is searched', async () => {
    const { engine, transport } = make();
    await engine.getBestMove(START_FEN, { movetimeMs: 10, elo: 1800 });
    expect(transport.sent.indexOf('setoption name UCI_Elo value 1800')).toBeLessThan(transport.sent.findIndex((l) => l.startsWith('go ')));
  });
});

describe('command queue', () => {
  it('runs searches one at a time: the second go waits for the first bestmove', async () => {
    const { engine, transport } = make({ holdSearches: true });
    const first = engine.getBestMove(START_FEN, { movetimeMs: 10 });
    const second = engine.getBestMove(START_FEN, { movetimeMs: 10 });
    await flush();
    expect(transport.sent.filter((l) => l.startsWith('go '))).toHaveLength(1);
    transport.finishSearch();
    await first;
    await flush();
    expect(transport.sent.filter((l) => l.startsWith('go '))).toHaveLength(2);
    transport.finishSearch();
    await second;
  });
});

describe('cancellation', () => {
  it('rejects at once, sending nothing, when the signal is already aborted', async () => {
    const { engine, transport, factory } = make();
    const c = new AbortController();
    c.abort();
    await expect(engine.getBestMove(START_FEN, { movetimeMs: 10, signal: c.signal })).rejects.toThrow(EngineAbortError);
    expect(factory).not.toHaveBeenCalled();
    expect(transport.sent).toEqual([]);
  });

  it('sends stop to a running search and rejects once the owed bestmove arrives', async () => {
    const { engine, transport } = make({ holdSearches: true });
    const c = new AbortController();
    const search = engine.getBestMove(START_FEN, { movetimeMs: 10_000, signal: c.signal });
    const caught = search.catch((e: Error) => e);
    await flush();
    expect(transport.searchingNow).toBe(true);
    c.abort();
    expect(await caught).toBeInstanceOf(EngineAbortError);
    expect(transport.sent.filter((l) => l === 'stop')).toHaveLength(1);
    expect(transport.searchingNow).toBe(false);
  });

  it('lets a following search start only after the stopped one has finished', async () => {
    const { engine, transport } = make({ holdSearches: true });
    const c = new AbortController();
    const first = engine.getBestMove(START_FEN, { movetimeMs: 10_000, signal: c.signal });
    const firstResult = first.catch((e: Error) => e);
    await flush();
    const second = engine.getBestMove(START_FEN, { movetimeMs: 10 });
    await flush();
    c.abort();
    expect(await firstResult).toBeInstanceOf(EngineAbortError);
    await flush();
    // The second search is running now; the stop belonged to the first.
    expect(transport.sent.filter((l) => l.startsWith('go '))).toHaveLength(2);
    transport.finishSearch();
    expect((await second).bestMove).toBe('e2e4');
    expect(transport.sent.filter((l) => l === 'stop')).toHaveLength(1);
  });

  it('drops a search that is still queued without ever sending go for it', async () => {
    const { engine, transport } = make({ holdSearches: true });
    const first = engine.getBestMove(START_FEN, { movetimeMs: 10 });
    await flush();
    const c = new AbortController();
    const queued = engine.getBestMove(START_FEN, { movetimeMs: 10, signal: c.signal });
    const caught = queued.catch((e: Error) => e);
    await flush();
    c.abort();
    expect(await caught).toBeInstanceOf(EngineAbortError);
    transport.finishSearch();
    await first;
    await flush();
    expect(transport.sent.filter((l) => l.startsWith('go '))).toHaveLength(1);
    expect(transport.sent.filter((l) => l === 'stop')).toHaveLength(0);
  });

  it('stops a search that overruns its movetime, then gives up on an engine that ignores stop', async () => {
    vi.useFakeTimers();
    const { engine, transport } = make({ holdSearches: true, ignoreStop: true });
    const search = engine.getBestMove(START_FEN, { movetimeMs: 100 });
    const caught = search.catch((e: Error) => e);
    await vi.advanceTimersByTimeAsync(10);
    expect(transport.searchingNow).toBe(true);
    await vi.advanceTimersByTimeAsync(100 + 5000 + 1);
    expect(transport.sent).toContain('stop');
    await vi.advanceTimersByTimeAsync(10_000);
    expect(await caught).toBeInstanceOf(Error);
  });
});

describe('worker failure', () => {
  it('fails the handshake with the worker\'s message and lets init be retried', async () => {
    const t = new FakeUciTransport({ silent: true });
    const engine = new UciEngine(() => t);
    const init = engine.init();
    const caught = init.catch((e: Error) => e);
    await flush();
    t.crash('Failed to load script');
    const err = await caught;
    expect(err).toBeInstanceOf(Error);
    expect((err as Error).message).toContain('Failed to load script');
    expect(t.terminated).toBe(true);
  });

  it('fails the search in flight when the worker dies', async () => {
    const { engine, transport } = make({ holdSearches: true });
    const search = engine.getBestMove(START_FEN, { movetimeMs: 10_000 });
    const caught = search.catch((e: Error) => e);
    await flush();
    transport.crash('out of memory');
    expect(((await caught) as Error).message).toContain('out of memory');
  });
});

describe('dispose', () => {
  it('quits, terminates the transport and is idempotent', async () => {
    const { engine, transport } = make();
    await engine.init();
    await engine.dispose();
    await engine.dispose();
    expect(transport.terminated).toBe(true);
    expect(transport.sent.filter((l) => l === 'quit')).toHaveLength(1);
  });

  it('cancels the search in flight and refuses new work', async () => {
    const { engine, transport } = make({ holdSearches: true });
    const search = engine.getBestMove(START_FEN, { movetimeMs: 10_000 });
    const caught = search.catch((e: Error) => e);
    await flush();
    await engine.dispose();
    expect(await caught).toBeInstanceOf(EngineAbortError);
    expect(transport.terminated).toBe(true);
    await expect(engine.getBestMove(START_FEN, { movetimeMs: 10 })).rejects.toThrow();
    await expect(engine.init()).rejects.toThrow();
  });

  it('does not create a worker if it is disposed before init', async () => {
    const { engine, factory } = make();
    await engine.dispose();
    expect(factory).not.toHaveBeenCalled();
  });
});
```

## File: src/engine/uciEngine.ts
```typescript
import { EngineAbortError } from '../domain/engine';
import type { ChessEngine, EngineMove, EngineOptions, EngineScore } from '../domain/engine';

/** One line in, one line out. The real transport is a Web Worker; tests use a scripted fake. */
export interface UciTransport {
  send(line: string): void;
  onLine(listener: (line: string) => void): void;
  /** The worker crashed or failed to load. */
  onError?(listener: (message: string) => void): void;
  terminate(): void;
}

export interface UciEngineConfig {
  /** Give up on the handshake after this long (the WASM download is part of it). */
  initTimeoutMs?: number;
  /** Extra time past `movetime` before an unanswered search is stopped, then abandoned. */
  searchGraceMs?: number;
  hashMb?: number;
}

const DEFAULT_ELO_RANGE = { min: 1320, max: 3190 };

type Waiter = (line: string) => void;

/**
 * Drives a UCI engine over a line transport with a strict discipline:
 *  - handshake `uci` → `uciok`, `isready` → `readyok` before anything else;
 *  - one command sequence at a time: a search only starts once the previous one has produced its `bestmove`;
 *  - cancellation sends `stop` and waits for the `bestmove` the engine still owes before moving on;
 *  - `dispose()` quits and terminates the transport.
 * The transport is created lazily by `init()`, so constructing this costs nothing.
 */
export class UciEngine implements ChessEngine {
  private transport: UciTransport | null = null;
  private initPromise: Promise<void> | null = null;
  private waiter: Waiter | null = null;
  private tail: Promise<unknown> = Promise.resolve();
  private disposed = false;
  private eloRange = { ...DEFAULT_ELO_RANGE };
  private limitedElo: number | null | undefined; // undefined: not set yet
  private rejectActive: ((e: Error) => void) | null = null;

  constructor(
    private readonly createTransport: () => UciTransport,
    private readonly config: UciEngineConfig = {},
  ) {}

  init(): Promise<void> {
    if (this.disposed) return Promise.reject(new Error('The engine has been disposed.'));
    this.initPromise ??= this.boot();
    return this.initPromise;
  }

  async getBestMove(fen: string, options: EngineOptions): Promise<EngineMove> {
    const { signal } = options;
    if (signal?.aborted) throw new EngineAbortError();
    await this.raceAbort(this.init(), signal);

    let started = false;
    const task = this.enqueue(async () => {
      if (signal?.aborted) throw new EngineAbortError();
      started = true;
      return this.search(fen, options);
    });
    // A search still waiting in the queue is dropped at once; a running one is stopped inside `search`.
    return signal ? this.raceAbort(task, signal, () => !started) : task;
  }

  async dispose(): Promise<void> {
    if (this.disposed) return;
    this.disposed = true;
    this.rejectActive?.(new EngineAbortError('The engine was disposed.'));
    const t = this.transport;
    this.transport = null;
    if (t) {
      try {
        t.send('stop');
        t.send('quit');
      } finally {
        t.terminate();
      }
    }
  }

  // ---- internals ----

  private enqueue<T>(task: () => Promise<T>): Promise<T> {
    const run = this.tail.then(() => {
      if (this.disposed) throw new EngineAbortError('The engine was disposed.');
      return task();
    });
    this.tail = run.catch(() => undefined);
    return run;
  }

  /** Reject as soon as `signal` aborts (when `when()` allows it); otherwise follow `promise`. */
  private raceAbort<T>(promise: Promise<T>, signal?: AbortSignal, when: () => boolean = () => true): Promise<T> {
    if (!signal) return promise;
    return new Promise<T>((resolve, reject) => {
      const onAbort = () => {
        if (when()) reject(new EngineAbortError());
      };
      signal.addEventListener('abort', onAbort, { once: true });
      promise.then(
        (v) => {
          signal.removeEventListener('abort', onAbort);
          resolve(v);
        },
        (e: unknown) => {
          signal.removeEventListener('abort', onAbort);
          reject(e instanceof Error ? e : new Error(String(e)));
        },
      );
    });
  }

  private send(line: string): void {
    this.transport?.send(line);
  }

  private async boot(): Promise<void> {
    const transport = this.createTransport();
    this.transport = transport;
    transport.onLine((line) => this.waiter?.(line));
    transport.onError?.((message) => this.rejectActive?.(new Error(`The chess engine failed: ${message}`)));
    const timeoutMs = this.config.initTimeoutMs ?? 30_000;

    try {
      await this.until(
        'uciok',
        (line) => {
          const m = /^option name UCI_Elo type spin default \d+ min (\d+) max (\d+)/.exec(line);
          if (m) this.eloRange = { min: Number(m[1]), max: Number(m[2]) };
          return line.trim() === 'uciok';
        },
        timeoutMs,
        'uci',
      );
      if (this.config.hashMb) this.send(`setoption name Hash value ${this.config.hashMb}`);
      await this.until('readyok', (line) => line.trim() === 'readyok', timeoutMs, 'isready');
    } catch (e) {
      this.initPromise = null;
      this.transport = null;
      transport.terminate();
      throw e;
    }
  }

  /** Send `command`, then resolve with the first line `done` accepts. */
  private until(label: string, done: (line: string) => boolean, timeoutMs: number, command?: string): Promise<string> {
    return new Promise<string>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.waiter = null;
        this.rejectActive = null;
        reject(new Error(`The chess engine did not answer "${label}" in time.`));
      }, timeoutMs);
      const finish = () => {
        clearTimeout(timer);
        this.waiter = null;
        this.rejectActive = null;
      };
      this.rejectActive = (e) => {
        finish();
        reject(e);
      };
      this.waiter = (line) => {
        if (done(line)) {
          finish();
          resolve(line);
        }
      };
      if (command) this.send(command);
    });
  }

  private async search(fen: string, options: EngineOptions): Promise<EngineMove> {
    const { signal, movetimeMs } = options;
    await this.configureStrength(options.elo);
    this.send(`position fen ${fen}`);
    await this.until('readyok', (line) => line.trim() === 'readyok', 10_000, 'isready');
    if (signal?.aborted) throw new EngineAbortError();

    let score: EngineScore | null = null;
    let stopSent = false;
    const stop = () => {
      if (stopSent) return;
      stopSent = true;
      this.send('stop');
    };
    const grace = this.config.searchGraceMs ?? 5_000;
    const watchdog = setTimeout(stop, movetimeMs + grace);
    signal?.addEventListener('abort', stop, { once: true });

    try {
      const line = await this.until(
        'bestmove',
        (l) => {
          const parsed = parseScore(l);
          if (parsed) score = parsed;
          return l.startsWith('bestmove');
        },
        movetimeMs + grace * 2,
        `go movetime ${Math.max(1, Math.round(movetimeMs))}`,
      );
      if (signal?.aborted) throw new EngineAbortError();
      return { bestMove: parseBestMove(line), score };
    } finally {
      clearTimeout(watchdog);
      signal?.removeEventListener('abort', stop);
    }
  }

  private async configureStrength(elo: number | undefined): Promise<void> {
    const target = elo === undefined ? null : Math.min(this.eloRange.max, Math.max(this.eloRange.min, Math.round(elo)));
    if (this.limitedElo === target) return;
    if (target === null) {
      this.send('setoption name UCI_LimitStrength value false');
    } else {
      this.send('setoption name UCI_LimitStrength value true');
      this.send(`setoption name UCI_Elo value ${target}`);
    }
    this.limitedElo = target;
  }
}

/** The score of the principal variation in an `info` line, ignoring bound estimates and other lines. */
export function parseScore(line: string): EngineScore | null {
  if (!line.startsWith('info ') || line.includes('lowerbound') || line.includes('upperbound')) return null;
  if (/\bmultipv (?!1\b)\d+/.test(line)) return null;
  const m = /\bscore (cp|mate) (-?\d+)/.exec(line);
  if (!m) return null;
  return { kind: m[1] === 'cp' ? 'cp' : 'mate', value: Number(m[2]) };
}

export function parseBestMove(line: string): string | null {
  const move = /^bestmove (\S+)/.exec(line)?.[1];
  return !move || move === '(none)' || move === '0000' ? null : move;
}
```

## File: src/hooks/useDrill.ts
```typescript
import type { IScheduler } from '../domain/scheduler';
import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { gradeAttempt, nextStep } from '../domain/drill';
import { resolveUserMove, uciSquares } from '../domain/moves';
import type { CardMap, Grade, PositionKey, Repertoire, RepertoireNode } from '../domain/types';

export type DrillPhase = 'idle' | 'stepping' | 'awaiting' | 'done';

export interface PlayedMove {
  san: string;
  by: 'you' | 'opponent' | 'auto';
  /** The repertoire's note on this move, if any. Only recorded once the move has been played. */
  comment?: string;
}

export interface Feedback {
  kind: 'correct' | 'wrong';
  from: string;
  to: string;
}

export interface RoundSummary {
  answered: number;
  clean: number;
}

interface Attempt {
  wrongTries: number;
  usedHint: boolean;
  revealed: boolean;
  /** The position has already been graded (a wrong move or reveal), so finishing it grades nothing more. */
  graded: boolean;
}

const FRESH: Attempt = { wrongTries: 0, usedHint: false, revealed: false, graded: false };
const OPPONENT_DELAY_MS = 550;
const AUTO_DELAY_MS = 260;
const WRONG_FLASH_MS = 900;

export function useDrill(
  rep: Repertoire,
  cards: CardMap,
  scheduler: IScheduler,
  onGrade: (key: PositionKey, grade: Grade, clean: boolean) => void,
) {
  const [phase, setPhase] = useState<DrillPhase>('idle');
  const [key, setKey] = useState<PositionKey>(rep.startFen);
  const [played, setPlayed] = useState<PlayedMove[]>([]);
  const [candidates, setCandidates] = useState<readonly RepertoireNode[]>([]);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [lastMove, setLastMove] = useState<{ from: string; to: string } | null>(null);
  const [hintFrom, setHintFrom] = useState<string[]>([]);
  const [summary, setSummary] = useState<RoundSummary>({ answered: 0, clean: 0 });
  const [, rerender] = useReducer((n: number) => n + 1, 0);

  const attempt = useRef<Attempt>({ ...FRESH });
  const visited = useRef<Set<PositionKey>>(new Set());
  const cardsRef = useRef(cards);
  cardsRef.current = cards;

  const reset = useCallback(() => {
    setPhase('idle');
    setKey(rep.startFen);
    setPlayed([]);
    setCandidates([]);
    setFeedback(null);
    setLastMove(null);
    setHintFrom([]);
    setSummary({ answered: 0, clean: 0 });
    attempt.current = { ...FRESH };
    visited.current = new Set();
  }, [rep]);

  useEffect(reset, [reset]);

  const start = useCallback(() => {
    reset();
    setPhase('stepping');
  }, [reset]);

  // Walk the line: auto-play opponent replies and known moves until the user is due, or the round ends.
  useEffect(() => {
    if (phase !== 'stepping') return;
    const step = nextStep(rep, key, cardsRef.current, Date.now(), scheduler, visited.current);
    if (step.kind === 'end') {
      setPhase('done');
      return;
    }
    if (step.kind === 'user-due') {
      attempt.current = { ...FRESH };
      setCandidates(step.moves);
      setHintFrom([]);
      setPhase('awaiting');
      return;
    }
    const { move } = step;
    const by = step.kind === 'opponent' ? 'opponent' : 'auto';
    const timer = setTimeout(
      () => {
        visited.current.add(key);
        setPlayed((p) => [...p, { san: move.san, by, comment: move.comment }]);
        setLastMove(uciSquares(move.uci));
        setFeedback(null);
        setKey(move.nextFen);
      },
      by === 'opponent' ? OPPONENT_DELAY_MS : AUTO_DELAY_MS,
    );
    return () => clearTimeout(timer);
  }, [phase, key, rep, scheduler]);

  useEffect(() => {
    if (feedback?.kind !== 'wrong') return;
    const timer = setTimeout(() => setFeedback(null), WRONG_FLASH_MS);
    return () => clearTimeout(timer);
  }, [feedback]);

  const grade = useCallback(
    (a: Attempt) => {
      const g = gradeAttempt(a);
      onGrade(key, g, g === 'good');
      a.graded = true;
    },
    [key, onGrade],
  );

  /** Returns true when the board should keep the piece where it was dropped. */
  const tryMove = useCallback(
    (from: string, to: string): boolean => {
      if (phase !== 'awaiting') return false;
      const resolved = resolveUserMove(key, from, to, { repertoireUcis: candidates.map((c) => c.uci) });
      if (!resolved) return false; // not a legal move: snap back, no penalty

      const a = attempt.current;
      const match = candidates.find((c) => c.uci === resolved.uci);
      if (!match) {
        a.wrongTries += 1;
        if (!a.graded) grade(a);
        setFeedback({ kind: 'wrong', from, to });
        rerender();
        return false;
      }

      const clean = !a.graded && !a.usedHint;
      if (!a.graded) grade(a);
      visited.current.add(key);
      setSummary((s) => ({ answered: s.answered + 1, clean: s.clean + (clean ? 1 : 0) }));
      setPlayed((p) => [...p, { san: resolved.san, by: 'you', comment: match.comment }]);
      setLastMove({ from, to });
      setFeedback({ kind: 'correct', from, to });
      setHintFrom([]);
      setCandidates([]);
      setKey(resolved.nextFen);
      setPhase('stepping');
      return true;
    },
    [phase, key, candidates, grade],
  );

  const hint = useCallback(() => {
    if (phase !== 'awaiting') return;
    attempt.current.usedHint = true;
    setHintFrom([...new Set(candidates.map((c) => uciSquares(c.uci).from))]);
    rerender();
  }, [phase, candidates]);

  const reveal = useCallback(() => {
    if (phase !== 'awaiting') return;
    const a = attempt.current;
    a.revealed = true;
    if (!a.graded) grade(a);
    rerender();
  }, [phase, grade]);

  const revealed = attempt.current.revealed && phase === 'awaiting';
  const arrow = revealed && candidates[0] ? uciSquares(candidates[0].uci) : null;

  return {
    phase,
    key,
    played,
    candidates,
    feedback,
    lastMove,
    hintFrom,
    arrow,
    summary,
    wrongTries: attempt.current.wrongTries,
    usedHint: attempt.current.usedHint,
    start,
    tryMove,
    hint,
    reveal,
  };
}
```

## File: src/hooks/useRepertoires.ts
```typescript
import { useMemo } from 'react';
import { loadBuiltinRepertoires } from '../domain/builtins';
import { parsePgn } from '../domain/pgn';
import type { PgnSource, Repertoire } from '../domain/types';

export interface RepertoireEntry {
  rep: Repertoire;
  builtin: boolean;
}

const BUILTINS: RepertoireEntry[] = loadBuiltinRepertoires().map((rep) => ({ rep, builtin: true }));

export function useRepertoires(customs: readonly PgnSource[]): RepertoireEntry[] {
  return useMemo(() => {
    const custom: RepertoireEntry[] = [];
    for (const c of customs) {
      const parsed = parsePgn(c.pgn, c.side, c.name, c.id);
      if (parsed.ok) custom.push({ rep: parsed.value, builtin: false });
    }
    return [...BUILTINS, ...custom];
  }, [customs]);
}
```

## File: src/hooks/useSparring.ts
```typescript
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChessEngine } from '../domain/engine';
import { reviewGame } from '../domain/review';
import type { GameReview } from '../domain/review';
import { IDLE_STATE, SparringSession } from '../domain/sparring';
import type { SparringConfig, SparringMove, SparringState } from '../domain/sparring';
import type { Side } from '../domain/types';
import { createLazyEngine } from '../engine/lazyEngine';

export type EngineStatus = 'loading' | 'ready' | 'failed';

export interface ReviewRun {
  status: 'idle' | 'running' | 'done' | 'failed';
  done: number;
  total: number;
  review: GameReview | null;
  error: string | null;
}

const NO_REVIEW: ReviewRun = { status: 'idle', done: 0, total: 0, review: null, error: null };
const REVIEW_MOVETIME_MS = 250;

/**
 * Owns the sparring session for as long as the Sparring tab is open. The engine (Worker + WASM) is fetched when the
 * tab opens, not before, and is terminated when it closes.
 */
export function useSparring() {
  const [state, setState] = useState<SparringState>(IDLE_STATE);
  const [engineStatus, setEngineStatus] = useState<EngineStatus>('loading');
  const [engineError, setEngineError] = useState<string | null>(null);
  const [reviewRun, setReviewRun] = useState<ReviewRun>(NO_REVIEW);
  const live = useRef<{ session: SparringSession; engine: ChessEngine } | null>(null);
  const reviewAbort = useRef<AbortController | null>(null);

  const boot = useCallback((engine: ChessEngine, alive: () => boolean) => {
    setEngineStatus('loading');
    setEngineError(null);
    engine.init().then(
      () => alive() && setEngineStatus('ready'),
      (e: unknown) => {
        if (!alive()) return;
        setEngineStatus('failed');
        setEngineError(e instanceof Error ? e.message : 'The chess engine could not be loaded.');
      },
    );
  }, []);

  useEffect(() => {
    const engine = createLazyEngine();
    const session = new SparringSession(engine);
    live.current = { session, engine };
    let alive = true;
    const off = session.subscribe(setState);
    boot(engine, () => alive);
    return () => {
      alive = false;
      off();
      reviewAbort.current?.abort();
      live.current = null;
      void session.dispose();
    };
  }, [boot]);

  const retryEngine = useCallback(() => {
    const current = live.current;
    if (current) boot(current.engine, () => live.current === current);
  }, [boot]);

  const start = useCallback((config: SparringConfig) => {
    reviewAbort.current?.abort();
    setReviewRun(NO_REVIEW);
    void live.current?.session.start(config);
  }, []);

  const userMove = useCallback((from: string, to: string) => live.current?.session.userMove(from, to, 'q') ?? false, []);
  const setElo = useCallback((elo: number) => live.current?.session.setElo(elo), []);
  const resign = useCallback(() => live.current?.session.resign(), []);
  const retry = useCallback(() => void live.current?.session.retry(), []);
  const restart = useCallback(() => {
    reviewAbort.current?.abort();
    setReviewRun(NO_REVIEW);
    void live.current?.session.restart();
  }, []);
  const reset = useCallback(() => {
    reviewAbort.current?.abort();
    setReviewRun(NO_REVIEW);
    live.current?.session.reset();
  }, []);

  const review = useCallback(async (moves: readonly SparringMove[], userSide: Side) => {
    const current = live.current;
    if (!current) return;
    reviewAbort.current?.abort();
    const controller = new AbortController();
    reviewAbort.current = controller;
    setReviewRun({ status: 'running', done: 0, total: 0, review: null, error: null });
    try {
      const result = await reviewGame(current.engine, moves, userSide, {
        movetimeMs: REVIEW_MOVETIME_MS,
        signal: controller.signal,
        onProgress: (done, total) => setReviewRun((r) => (r.status === 'running' ? { ...r, done, total } : r)),
      });
      if (!controller.signal.aborted) setReviewRun({ status: 'done', done: 0, total: 0, review: result, error: null });
    } catch (e) {
      if (controller.signal.aborted) return;
      setReviewRun({ ...NO_REVIEW, status: 'failed', error: e instanceof Error ? e.message : 'The review failed.' });
    }
  }, []);

  return { state, engineStatus, engineError, retryEngine, reviewRun, start, userMove, setElo, resign, retry, restart, reset, review };
}
```

## File: src/hooks/useStore.ts
```typescript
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
```

## File: src/storage/browserStore.ts
```typescript
import type { KeyValueStore } from './stateStorage';

/** The browser's localStorage, or null when it is unavailable (blocked, private mode). The only file that touches it. */
export function browserStore(): KeyValueStore | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}
```

## File: src/storage/stateStorage.test.ts
```typescript
import { describe, expect, it } from 'vitest';
import { fsrsScheduler } from '../domain/fsrs';
import { EMPTY_STATE } from '../domain/serialize';
import type { StoredState } from '../domain/serialize';
import { loadState, saveState, STORAGE_KEY } from './stateStorage';
import type { KeyValueStore } from './stateStorage';

function memoryStore(initial: Record<string, string> = {}): KeyValueStore & { data: Record<string, string> } {
  const data = { ...initial };
  return {
    data,
    getItem: (k) => data[k] ?? null,
    setItem: (k, v) => {
      data[k] = v;
    },
  };
}

const throwing: KeyValueStore = {
  getItem: () => {
    throw new Error('blocked');
  },
  setItem: () => {
    throw new Error('quota exceeded');
  },
};

const state: StoredState = {
  customRepertoires: [{ id: 'c1', name: 'Mine', side: 'b', pgn: '1. e4 c5' }],
  cards: { k: fsrsScheduler.review(fsrsScheduler.newCard('k', 1000), 'good', 1000) },
  attempts: [{ at: 1, positionKey: 'k', firstTry: true }],
  selectedId: 'c1',
  mistakes: { m: { key: 'm', side: 'w', bestUci: 'e2e4', bestSan: 'e4', playedSan: 'a3', lossCp: 200, cls: 'mistake', addedAt: 5 } },
  mistakeCards: { m: fsrsScheduler.newCard('m', 5) },
};

describe('loadState', () => {
  it('starts empty when nothing is saved', () => {
    expect(loadState(memoryStore())).toEqual(EMPTY_STATE);
  });

  it('reads back what saveState wrote, including the mistake deck', () => {
    const store = memoryStore();
    expect(saveState(store, state)).toBe(true);
    expect(loadState(store)).toEqual(state);
  });

  it('writes under the key earlier versions used, so existing progress keeps loading', () => {
    const store = memoryStore();
    saveState(store, state);
    expect(Object.keys(store.data)).toEqual([STORAGE_KEY]);
    expect(STORAGE_KEY).toBe('opening-trainer:v1');
  });

  it('starts empty, without throwing, on corrupt or unsupported data', () => {
    expect(loadState(memoryStore({ [STORAGE_KEY]: '{oops' }))).toEqual(EMPTY_STATE);
    expect(loadState(memoryStore({ [STORAGE_KEY]: '[]' }))).toEqual(EMPTY_STATE);
    expect(loadState(memoryStore({ [STORAGE_KEY]: '{"version":99}' }))).toEqual(EMPTY_STATE);
    expect(loadState(memoryStore({ [STORAGE_KEY]: '' }))).toEqual(EMPTY_STATE);
  });

  it('migrates a version-1 (SM-2) save', () => {
    const v1 = JSON.stringify({
      version: 1,
      customRepertoires: [],
      attempts: [],
      selectedId: null,
      cards: { k: { positionKey: 'k', intervalDays: 6, easeFactor: 2.5, repetitions: 2, lapses: 0, dueAt: 5_000_000_000 } },
    });
    const loaded = loadState(memoryStore({ [STORAGE_KEY]: v1 }));
    expect(loaded.cards.k).toMatchObject({ reps: 2, stability: 6 });
    expect(loaded.mistakes).toEqual({});
  });

  it('starts empty when storage is blocked or absent', () => {
    expect(loadState(throwing)).toEqual(EMPTY_STATE);
    expect(loadState(null)).toEqual(EMPTY_STATE);
  });
});

describe('saveState', () => {
  it('reports failure instead of throwing when storage is full, blocked or absent', () => {
    expect(saveState(throwing, state)).toBe(false);
    expect(saveState(null, state)).toBe(false);
  });
});
```

## File: src/storage/stateStorage.ts
```typescript
import { decodeState, EMPTY_STATE, encodeState } from '../domain/serialize';
import type { StoredState } from '../domain/serialize';

/** The slice of the Web Storage API we use, so tests can swap in memory and the domain never sees `localStorage`. */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** The key every version has used; the format version is inside the JSON. */
export const STORAGE_KEY = 'opening-trainer:v1';

/** Saved state, or an empty one if nothing is saved, storage is blocked, or the data cannot be read. */
export function loadState(store: KeyValueStore | null): StoredState {
  if (!store) return EMPTY_STATE;
  try {
    const raw = store.getItem(STORAGE_KEY);
    if (!raw) return EMPTY_STATE;
    const decoded = decodeState(raw);
    return decoded.ok ? decoded.value : EMPTY_STATE;
  } catch {
    return EMPTY_STATE;
  }
}

/** Save the state. False when storage is missing, blocked or full; the app then keeps working in memory. */
export function saveState(store: KeyValueStore | null, state: StoredState): boolean {
  if (!store) return false;
  try {
    store.setItem(STORAGE_KEY, encodeState(state));
    return true;
  } catch {
    return false;
  }
}
```

## File: src/App.tsx
```typescript
import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { Dashboard } from './components/Dashboard';
import { DrillView } from './components/DrillView';
import { ExploreView } from './components/ExploreView';
import { RepertoirePicker } from './components/RepertoirePicker';
import { fsrsScheduler } from './domain/fsrs';
import { addToDeck, removeFromDeck } from './domain/mistakes';
import type { MistakeItem } from './domain/mistakes';
import { userPositions } from './domain/repertoire';
import type { CardMap, Grade, PgnSource, PositionKey, RepertoireNode } from './domain/types';
import { useRepertoires } from './hooks/useRepertoires';
import { useStore } from './hooks/useStore';

/** The one place the scheduling algorithm is chosen. Any `IScheduler` can go here. */
const scheduler = fsrsScheduler;

/** The Stockfish UI and its engine are fetched only when the Sparring tab is first opened. */
const SparringView = lazy(() => import('./components/SparringView'));

const TABS = [
  { id: 'repertoires', label: 'Repertoires' },
  { id: 'explore', label: 'Explore' },
  { id: 'drill', label: 'Drill' },
  { id: 'sparring', label: 'Sparring' },
  { id: 'progress', label: 'Progress' },
] as const;
type TabId = (typeof TABS)[number]['id'];

function tabFromHash(): TabId {
  const id = window.location.hash.replace('#', '');
  return TABS.find((t) => t.id === id)?.id ?? 'repertoires';
}

export function App() {
  const [state, setState] = useStore();
  const entries = useRepertoires(state.customRepertoires);
  const [tab, setTab] = useState<TabId>(tabFromHash);
  const [sparPath, setSparPath] = useState<readonly RepertoireNode[] | null>(null);

  useEffect(() => {
    const onHash = () => setTab(tabFromHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const selected = entries.find((e) => e.rep.id === state.selectedId) ?? entries[0];
  const rep = selected.rep;

  const select = useCallback((id: string) => setState((s) => ({ ...s, selectedId: id })), [setState]);

  const onGrade = useCallback(
    (key: PositionKey, grade: Grade, clean: boolean) => {
      const now = Date.now();
      setState((s) => ({
        ...s,
        cards: { ...s.cards, [key]: scheduler.review(s.cards[key] ?? scheduler.newCard(key, now), grade, now) },
        attempts: [...s.attempts, { at: now, positionKey: key, firstTry: clean }],
      }));
    },
    [setState],
  );

  const onSaveMistakes = useCallback(
    (items: MistakeItem[]) => setState((s) => ({ ...s, mistakes: addToDeck(s.mistakes, items) })),
    [setState],
  );

  const onGradeMistake = useCallback(
    (key: PositionKey, grade: Grade) => {
      const now = Date.now();
      setState((s) => ({
        ...s,
        mistakeCards: { ...s.mistakeCards, [key]: scheduler.review(s.mistakeCards[key] ?? scheduler.newCard(key, now), grade, now) },
      }));
    },
    [setState],
  );

  const onRemoveMistake = useCallback(
    (key: PositionKey) =>
      setState((s) => ({
        ...s,
        mistakes: removeFromDeck(s.mistakes, key),
        mistakeCards: Object.fromEntries(Object.entries(s.mistakeCards).filter(([k]) => k !== key)) as CardMap,
      })),
    [setState],
  );

  const onSpar = useCallback((path: readonly RepertoireNode[]) => {
    setSparPath(path);
    window.location.hash = '#sparring';
  }, []);

  const onImport = useCallback(
    (source: PgnSource) =>
      setState((s) => ({ ...s, customRepertoires: [...s.customRepertoires, source], selectedId: source.id })),
    [setState],
  );

  const onRemove = useCallback(
    (id: string) =>
      setState((s) => ({
        ...s,
        customRepertoires: s.customRepertoires.filter((c) => c.id !== id),
        selectedId: s.selectedId === id ? null : s.selectedId,
      })),
    [setState],
  );

  const onReset = useCallback(() => {
    const own = new Set(userPositions(rep));
    setState((s) => ({
      ...s,
      cards: Object.fromEntries(Object.entries(s.cards).filter(([k]) => !own.has(k))) as CardMap,
      attempts: s.attempts.filter((a) => !own.has(a.positionKey)),
    }));
  }, [rep, setState]);

  const view = useMemo(() => {
    switch (tab) {
      case 'explore':
        return <ExploreView rep={rep} cards={state.cards} scheduler={scheduler} onSpar={onSpar} />;
      case 'drill':
        return <DrillView rep={rep} cards={state.cards} scheduler={scheduler} onGrade={onGrade} />;
      case 'sparring':
        return (
          <Suspense fallback={<p className="mute">Loading sparring…</p>}>
            <SparringView
              key={rep.id}
              rep={rep}
              cards={state.cards}
              scheduler={scheduler}
              initialPath={sparPath}
              deck={state.mistakes}
              mistakeCards={state.mistakeCards}
              onSaveMistakes={onSaveMistakes}
              onGradeMistake={onGradeMistake}
              onRemoveMistake={onRemoveMistake}
            />
          </Suspense>
        );
      case 'progress':
        return <Dashboard rep={rep} cards={state.cards} scheduler={scheduler} attempts={state.attempts} onReset={onReset} />;
      default:
        return (
          <RepertoirePicker
            entries={entries}
            selectedId={rep.id}
            cards={state.cards}
            scheduler={scheduler}
            onSelect={select}
            onImport={onImport}
            onRemove={onRemove}
          />
        );
    }
  }, [tab, rep, entries, state.cards, state.attempts, state.mistakes, state.mistakeCards, sparPath, onGrade, onReset, select, onImport, onRemove, onSpar, onSaveMistakes, onGradeMistake, onRemoveMistake]);

  return (
    <div className="app">
      <header className="top">
        <div className="brand">
          <h1>Opening trainer</h1>
          <span className="mute">
            {rep.name} · {rep.side === 'w' ? 'White' : 'Black'}
          </span>
        </div>
        <nav className="tabs" aria-label="Sections">
          {TABS.map((t) => (
            <a key={t.id} href={`#${t.id}`} className={t.id === tab ? 'tab on' : 'tab'} aria-current={t.id === tab ? 'page' : undefined}>
              {t.label}
            </a>
          ))}
        </nav>
      </header>
      <main>{view}</main>
    </div>
  );
}
```

## File: src/architecture.test.ts
```typescript
import { describe, expect, it } from 'vitest';

/** Every source file as text. `import.meta.glob` keeps this free of Node types and extra dependencies. */
const files = import.meta.glob<string>('./**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true });

const GLOBALS = /(?<![.\w$])(window|document|localStorage|sessionStorage|navigator|location|indexedDB|Worker|self)\b/g;
const REACT = /^react($|\/|-)/;

interface Rule {
  folder: string;
  /** Package imports allowed in production code (tests may also use vitest). */
  packages: RegExp[];
  /** Local folders this layer must not depend on. */
  noLayers: string[];
  noReact: boolean;
  noGlobals: boolean;
  /** Files exempt from the globals ban. */
  globalsOk?: string[];
}

const RULES: Rule[] = [
  { folder: 'domain', packages: [/^chess\.js$/], noLayers: ['components', 'hooks', 'engine', 'storage', 'App'], noReact: true, noGlobals: true },
  { folder: 'engine', packages: [/^stockfish\//], noLayers: ['components', 'hooks', 'storage', 'App'], noReact: true, noGlobals: false },
  { folder: 'storage', packages: [], noLayers: ['components', 'hooks', 'engine', 'App'], noReact: true, noGlobals: true, globalsOk: ['browserStore.ts'] },
];

const stripComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:\w'"`])\/\/.*$/gm, '$1');
const stripStrings = (s: string) => s.replace(/'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`/g, '""');
export const importsOf = (src: string): string[] =>
  [...stripComments(src).matchAll(/(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)].map((m) => m[1]);
export const globalsOf = (src: string): string[] => [...stripStrings(stripComments(src)).matchAll(GLOBALS)].map((m) => m[1]);

/** Every broken rule in `src`, which lives in `src/<folder>/<name>`. */
function violations(rule: Rule, name: string, src: string): string[] {
  const isTest = /\.(test|contract)\.tsx?$/.test(name);
  const found: string[] = [];
  for (const spec of importsOf(src)) {
    // Only `../x` leaves the folder; `./engine` is a sibling file (domain/engine.ts), not the engine layer.
    const layer = spec.startsWith('../') ? spec.split('/').filter((p) => p !== '..')[0].replace(/\.tsx?$/, '') : null;
    if (rule.noReact && REACT.test(spec)) found.push(`imports ${spec}`);
    else if (layer && rule.noLayers.includes(layer)) found.push(`imports ../${layer} (${spec})`);
    else if (!spec.startsWith('.') && !REACT.test(spec) && !(isTest && spec === 'vitest') && !rule.packages.some((p) => p.test(spec))) {
      found.push(`imports package ${spec}`);
    }
  }
  if (rule.noGlobals && !isTest && !rule.globalsOk?.includes(name)) for (const g of new Set(globalsOf(src))) found.push(`uses ${g}`);
  return found;
}

describe('architecture boundaries', () => {
  for (const rule of RULES) {
    const mine = Object.entries(files).filter(([p]) => p.startsWith(`./${rule.folder}/`));

    it(`src/${rule.folder} has files to check`, () => expect(mine.length).toBeGreaterThan(0));

    it(`src/${rule.folder} keeps to its layer`, () => {
      const broken = mine.flatMap(([path, src]) => violations(rule, path.split('/').pop()!, src).map((v) => `${path} ${v}`));
      expect(broken).toEqual([]);
    });
  }

  it('catches what it is meant to catch', () => {
    const domain = RULES[0];
    expect(violations(domain, 'x.ts', "import React from 'react';")).toEqual(['imports react']);
    expect(violations(domain, 'x.ts', "import { useStore } from '../hooks/useStore';")).toEqual(['imports ../hooks (../hooks/useStore)']);
    expect(violations(domain, 'x.ts', "import { z } from 'zod';")).toEqual(['imports package zod']);
    expect(violations(domain, 'x.ts', "const v = localStorage.getItem('k');")).toEqual(['uses localStorage']);
    expect(violations(domain, 'x.ts', 'const w = window.innerWidth;')).toEqual(['uses window']);
    expect(violations(domain, 'x.test.ts', "import { it } from 'vitest'; localStorage.clear();")).toEqual([]);
    expect(violations(domain, 'x.ts', "import { Chess } from 'chess.js'; import { a } from './fen';")).toEqual([]);
    expect(violations(domain, 'x.ts', "// a Web Worker, window, localStorage\nconst s = 'location';")).toEqual([]);
    expect(violations(domain, 'x.ts', "const e = import('react');")).toEqual(['imports react']);
    expect(violations(domain, 'x.ts', "import { ChessEngine } from './engine';")).toEqual([]);
    expect(violations(RULES[2], 'x.ts', "import { s } from '../domain/serialize'; import { e } from '../engine/uciEngine';")).toEqual(['imports ../engine (../engine/uciEngine)']);
  });
});
```

## File: src/main.tsx
```typescript
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { ErrorBoundary } from './components/ErrorBoundary';
import './styles.css';

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element');
createRoot(root).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);
```

## File: src/styles.css
```css
:root {
  color-scheme: dark;
  --bg: #1b1612;
  --panel: #251e18;
  --line: #3b3027;
  --ink: #f3e9d8;
  --mute: #a99a85;
  --ok: #4cb782;
  --bad: #e5534b;
  --gold: #f2c14e;
  --wood: #a8764b;
  font-family: Inter, system-ui, sans-serif;
}
* { box-sizing: border-box; min-width: 0; }
html, body { margin: 0; background: var(--bg); color: var(--ink); }
body { font-size: 16px; line-height: 1.5; overflow-x: clip; }
h1, h2, h3 { font-family: Outfit, Inter, sans-serif; line-height: 1.1; margin: 0; }
h1 { font-size: 1.6rem; font-weight: 700; }
h2 { font-size: 1.5rem; font-weight: 600; }
h3 { font-size: 1.05rem; font-weight: 600; }
p { margin: 0; }
.mute { color: var(--mute); }
.bad { color: var(--bad); }
.app { max-width: 1240px; margin: 0 auto; padding: 0 max(16px, 3vw) 48px; }

.top { display: flex; flex-wrap: wrap; align-items: end; justify-content: space-between; gap: 12px 24px; padding: 24px 0 18px; }
.brand { display: grid; gap: 4px; }
.tabs { display: flex; flex-wrap: wrap; gap: 4px; }
.tab { display: inline-flex; align-items: center; min-height: 44px; padding: 0 16px; border-radius: 10px; color: var(--mute); text-decoration: none; font-weight: 500; }
.tab:hover { color: var(--ink); }
.tab.on { background: var(--ink); color: var(--bg); }
a:focus-visible, button:focus-visible, input:focus-visible, textarea:focus-visible, label:focus-within { outline: 2px solid var(--gold); outline-offset: 2px; }

.stack { display: grid; gap: 12px; }
.stack-lg { display: grid; gap: 24px; }
.row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.panel { background: var(--panel); border: 1px solid var(--line); border-radius: 14px; padding: 18px; }

.split { display: grid; grid-template-columns: minmax(0, 560px) minmax(0, 1fr); gap: 28px; align-items: start; }
.board-col { display: grid; gap: 12px; }
.board { width: 100%; max-width: 560px; border-radius: 8px; overflow: hidden; box-shadow: 0 12px 36px rgba(0, 0, 0, 0.45); border: 6px solid #4a3626; background: #4a3626; }
@media (max-width: 860px) { .split { grid-template-columns: minmax(0, 1fr); } }

.btn { display: inline-flex; align-items: center; justify-content: center; min-height: 44px; padding: 0 18px; border-radius: 10px; border: 1px solid var(--line); background: #31271f; color: var(--ink); font: 600 1rem Inter, sans-serif; cursor: pointer; }
.btn:hover:not(:disabled) { background: #3d3026; }
.btn:disabled { opacity: 0.45; cursor: default; }
.btn.primary { background: var(--ok); border-color: var(--ok); color: #0d2018; }
.btn.primary:hover:not(:disabled) { background: #5cc994; }
.btn.ghost { background: transparent; }
.btn.danger { background: var(--bad); border-color: var(--bad); color: #2a0c0a; }

.cards { list-style: none; margin: 0; padding: 0; display: grid; gap: 10px; grid-template-columns: repeat(auto-fill, minmax(min(100%, 300px), 1fr)); }
.card { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; background: var(--panel); border: 1px solid var(--line); border-radius: 14px; padding: 6px; }
.card.active { border-color: var(--ok); box-shadow: inset 0 0 0 1px var(--ok); }
.card-main { flex: 1 1 220px; display: grid; gap: 4px; text-align: left; background: none; border: 0; color: inherit; font: inherit; padding: 12px; min-height: 44px; cursor: pointer; border-radius: 10px; }
.card-title { font: 600 1.15rem Outfit, sans-serif; }
.card-meta { color: var(--mute); font-size: 0.9rem; }

form label { display: grid; gap: 6px; font-weight: 500; }
form label.inline { display: inline-flex; gap: 8px; align-items: center; min-height: 44px; margin-right: 16px; }
fieldset { border: 0; padding: 0; margin: 0; }
legend { font-weight: 500; padding: 0; margin-bottom: 2px; }
input[type='text'], input:not([type]), textarea { width: 100%; font: 1rem Inter, sans-serif; color: var(--ink); background: #17120e; border: 1px solid var(--line); border-radius: 10px; padding: 11px 12px; min-height: 44px; }
textarea { font-family: ui-monospace, Menlo, Consolas, monospace; font-size: 0.95rem; resize: vertical; }
input[type='radio'] { width: 20px; height: 20px; accent-color: var(--ok); }
.file { cursor: pointer; font-weight: 600; }
.error { color: #ffb4ae; background: rgba(229, 83, 75, 0.14); border: 1px solid var(--bad); padding: 10px 12px; border-radius: 10px; }

.moves { list-style: none; padding: 0; margin: 0; display: flex; flex-wrap: wrap; gap: 4px; }
.chip { display: inline-flex; align-items: center; min-height: 36px; padding: 0 10px; border-radius: 8px; background: #31271f; color: var(--ink); border: 0; font: 500 0.95rem Inter, sans-serif; }
button.chip { cursor: pointer; }
button.chip:hover { background: #45372b; }
.chip.you { background: rgba(76, 183, 130, 0.22); }
.chip.opponent { background: #31271f; }
.chip.auto { background: transparent; border: 1px dashed var(--line); color: var(--mute); }
.idea { padding: 12px 14px; background: rgba(242, 193, 78, 0.1); border-left: 3px solid var(--gold); border-radius: 6px; }
.notes { margin: 0; padding-left: 18px; color: var(--mute); display: grid; gap: 4px; }
.notes strong { color: var(--ink); }
.prompt { font: 600 1.2rem Outfit, sans-serif; }

.tiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 12px; }
.tile { background: var(--panel); border: 1px solid var(--line); border-radius: 14px; padding: 18px; }
.tile-value { font: 700 clamp(2.2rem, 6vw, 3.4rem) Outfit, sans-serif; line-height: 1; }
.tile-label { margin-top: 6px; color: var(--mute); }
.bar { display: flex; height: 18px; border-radius: 9px; overflow: hidden; background: #17120e; }
.seg.mastered, .dot.mastered { background: var(--ok); }
.seg.learning, .dot.learning { background: var(--gold); }
.seg.new, .dot.new { background: #6f6355; }
.legend { list-style: none; padding: 0; margin: 0; display: flex; flex-wrap: wrap; gap: 8px 22px; }
.dot { display: inline-block; width: 12px; height: 12px; border-radius: 50%; margin-right: 6px; }

@media (prefers-reduced-motion: reduce) { * { transition: none !important; animation: none !important; } }

.notes { margin: 0; padding: 0; list-style: none; display: grid; gap: 6px; color: var(--mute, inherit); font-size: 0.9rem; }

.dot.due, .tag.due { background: #e5684f; }
.tree { list-style: none; margin: 0; padding: 0; display: grid; gap: 3px; max-height: 420px; overflow: auto; }
.tree-row { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; width: 100%; min-height: 36px; padding: 4px 10px; border: 0; border-left: 4px solid #4a3d31; border-radius: 6px; background: #2b221b; color: var(--ink); font: 500 0.95rem Inter, sans-serif; text-align: left; cursor: pointer; }
.tree-row:hover { background: #3a2e25; }
.tree-row.selected { box-shadow: inset 0 0 0 2px var(--gold); }
.tree-row.new { border-left-color: #8a7b69; }
.tree-row.learning { border-left-color: var(--gold); }
.tree-row.due { border-left-color: #e5684f; }
.tree-row.mastered { border-left-color: var(--ok); }
.tree-no { color: var(--mute); min-width: 3ch; }
.tree-san { font-weight: 700; }
.tree-note { font-size: 0.8rem; }
.tag { padding: 1px 8px; border-radius: 999px; font-size: 0.75rem; font-weight: 600; color: #1b1612; }
.tag.new { background: #8a7b69; }
.tag.learning { background: var(--gold); }
.tag.mastered { background: var(--ok); }
.badge { padding: 1px 8px; border-radius: 999px; font-size: 0.75rem; font-weight: 600; color: var(--gold); border: 1px solid var(--gold); }

.board-with-bar { display: flex; gap: 10px; align-items: stretch; }
.board-with-bar .board { flex: 1; min-width: 0; }
.evalbar { position: relative; width: 32px; flex: none; display: flex; flex-direction: column; border-radius: 6px; overflow: hidden; background: #17120e; border: 1px solid var(--line); }
.evalbar.black { flex-direction: column-reverse; }
.evalbar-black { background: #2a2420; flex-basis: 0; transition: flex-grow 0.4s ease; }
.evalbar-white { background: #f1e8d8; flex-basis: 0; transition: flex-grow 0.4s ease; }
.evalbar-label { position: absolute; left: 0; right: 0; text-align: center; font: 700 0.62rem Inter, sans-serif; letter-spacing: -0.02em; }
.evalbar-label.on-white { color: #2a2420; }
.evalbar-label.on-black { color: #f1e8d8; }
.evalbar.white .evalbar-label.on-white, .evalbar.black .evalbar-label.on-black { bottom: 4px; }
.evalbar.white .evalbar-label.on-black, .evalbar.black .evalbar-label.on-white { top: 4px; }
.review-list { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; }
.review-row { display: grid; grid-template-columns: auto 1fr auto; align-items: center; gap: 10px; width: 100%; padding: 8px 10px; border: 0; border-left: 4px solid #4a3d31; border-radius: 6px; background: #2b221b; color: var(--ink); font: 500 0.92rem Inter, sans-serif; text-align: left; cursor: pointer; }
.review-row:hover { background: #3a2e25; }
.review-row.selected { box-shadow: inset 0 0 0 2px var(--gold); }
.review-row.inaccuracy { border-left-color: var(--gold); }
.review-row.mistake { border-left-color: #e8894a; }
.review-row.blunder { border-left-color: #e5534b; }
.tag.inaccuracy { background: var(--gold); }
.tag.mistake { background: #e8894a; }
.tag.blunder { background: #e5534b; }
input[type=range] { width: 100%; accent-color: var(--gold); }
progress { width: 100%; accent-color: var(--ok); }
```

## File: src/vite-env.d.ts
```typescript
/// <reference types="vite/client" />
```

## File: CLAUDE.md
```markdown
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
```

## File: index.html
```html
<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Opening trainer</title>
    <meta name="claude:search" content="A chess opening repertoire trainer. Browse built-in repertoires (Vienna Game and English Opening as White, Caro-Kann as Black) or import your own PGN with variations, explore the move tree, then drill positions with spaced repetition. Shows a progress dashboard. Dark wooden-board look; also called an opening flashcard or chess repertoire builder." />
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=Outfit:wght@500;600;700&display=swap" rel="stylesheet" />
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
```

## File: package.json
```json
{
  "name": "opening-trainer",
  "private": true,
  "version": "0.1.0",
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "test": "vitest",
    "typecheck": "tsc --noEmit"
  },
  "dependencies": {
    "chess.js": "1.0.0",
    "react": "19.1.0",
    "react-chessboard": "5.12.4",
    "react-dom": "19.1.0",
    "stockfish": "19.0.2"
  },
  "devDependencies": {
    "@types/react": "19.1.8",
    "@types/react-dom": "19.1.6",
    "@vitejs/plugin-react": "4.3.4",
    "typescript": "5.6.3",
    "vite": "5.4.11",
    "vitest": "2.1.8"
  }
}
```

## File: tsconfig.json
```json
{
  "compilerOptions": {
    "target": "ES2020",
    "lib": ["ES2020", "DOM", "DOM.Iterable"],
    "module": "ESNext",
    "moduleResolution": "bundler",
    "jsx": "react-jsx",
    "strict": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "skipLibCheck": true,
    "isolatedModules": true,
    "noEmit": true
  },
  "include": ["src"]
}
```

## File: vite.config.ts
```typescript
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: './',
  plugins: [react()],
});
```



# Git Logs
