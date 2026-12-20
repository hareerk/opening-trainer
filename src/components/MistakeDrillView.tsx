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
  /** The app's clock (the Demo Clock can shift it). */
  now: () => number;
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

export function MistakeDrillView({ deck, cards, scheduler, now, only, onGrade, onRemove, onExit }: Props) {
  // The queue is fixed when the drill opens, so grading a card does not reshuffle the one on screen.
  const queue = useMemo<MistakeItem[]>(() => dueMistakes(deck, cards, now(), scheduler, only ?? undefined), []); // eslint-disable-line react-hooks/exhaustive-deps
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
