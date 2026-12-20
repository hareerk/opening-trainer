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
  /** The app's clock (the Demo Clock can shift it). */
  now: () => number;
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

export function RepertoirePicker({ entries, selectedId, cards, scheduler, now, onSelect, onImport, onRemove }: Props) {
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

  const at = now();
  return (
    <div className="stack-lg">
      <ul className="cards" aria-label="Repertoires">
        {entries.map(({ rep, builtin }) => {
          const total = userPositions(rep).length;
          const due = dueKeys(rep, cards, at, scheduler).length;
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
