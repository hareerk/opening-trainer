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
  /** The app's clock (the Demo Clock can shift it). */
  now: () => number;
  onGrade: (key: PositionKey, grade: Grade, clean: boolean) => void;
}

const GREEN: CSSProperties = { background: 'rgba(76, 183, 130, 0.75)' };
const RED: CSSProperties = { background: 'rgba(229, 83, 75, 0.8)' };
const HINT: CSSProperties = { boxShadow: 'inset 0 0 0 5px rgba(242, 193, 78, 0.95)' };
const LAST: CSSProperties = { background: 'rgba(242, 193, 78, 0.3)' };

export function DrillView({ rep, cards, scheduler, now, onGrade }: Props) {
  const d = useDrill(rep, cards, scheduler, now, onGrade);
  const dueCount = dueKeys(rep, cards, now(), scheduler).length;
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
                  : 'All caught up — nothing is due right now.'}
              </p>
              <button type="button" className="btn primary" disabled={dueCount === 0} onClick={d.start}>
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
