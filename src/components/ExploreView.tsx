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
  /** The app's clock (the Demo Clock can shift it). */
  now: () => number;
  /** Start a sparring game from the position now on the board. */
  onSpar: (path: readonly RepertoireNode[]) => void;
}

export function ExploreView({ rep, cards, scheduler, now, onSpar }: Props) {
  const [path, setPath] = useState<RepertoireNode[]>([]);
  const [flipped, setFlipped] = useState(false);

  useEffect(() => {
    setPath([]);
    setFlipped(false);
  }, [rep]);

  const rows = useMemo(() => buildOutline(rep, cards, scheduler, now()), [rep, cards, scheduler, now]);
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
