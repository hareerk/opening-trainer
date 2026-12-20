import { useState } from 'react';
import type { AttemptRecord, CardMap, Repertoire } from '../domain/types';
import type { IScheduler } from '../domain/scheduler';
import { computeStats } from '../domain/stats';

interface Props {
  rep: Repertoire;
  cards: CardMap;
  scheduler: IScheduler;
  /** The app's clock (the Demo Clock can shift it). */
  now: () => number;
  attempts: readonly AttemptRecord[];
  onReset: () => void;
}


export function Dashboard({ rep, cards, scheduler, now, attempts, onReset }: Props) {
  const [armed, setArmed] = useState(false);
  const s = computeStats(rep, cards, attempts, now(), scheduler);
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
