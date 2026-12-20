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
  /** The app's clock (the Demo Clock can shift it). */
  now: () => number;
  /** A position in the repertoire chosen elsewhere (Explore's "Spar from here"). */
  initialPath: readonly RepertoireNode[] | null;
  deck: MistakeDeck;
  mistakeCards: CardMap;
  onSaveMistakes: (items: MistakeItem[]) => void;
  onGradeMistake: (key: PositionKey, grade: Grade) => void;
  onRemoveMistake: (key: PositionKey) => void;
}

export default function SparringView(props: Props) {
  const { rep, cards, scheduler, now, initialPath, deck, mistakeCards } = props;
  const sp = useSparring();
  const { state } = sp;

  const [elo, setEloValue] = useState(1600);
  const [userSide, setUserSide] = useState<Side>(rep.side);
  const [fromLine, setFromLine] = useState(initialPath !== null && initialPath.length > 0);
  const [path, setPath] = useState<readonly RepertoireNode[]>(initialPath ?? []);
  const [drill, setDrill] = useState<{ only: ReadonlySet<PositionKey> | null } | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const [saved, setSaved] = useState(false);

  const rows = useMemo(() => buildOutline(rep, cards, scheduler, now()), [rep, cards, scheduler, now]);
  const startKey = path.length > 0 ? path[path.length - 1].nextFen : rep.startFen;
  const startBlack = sideToMove(rep.startFen) === 'b';
  const leadText = path.length > 0 ? pathText(path, startBlack) : '';

  const dueCount = dueMistakes(deck, mistakeCards, now(), scheduler).length;
  const deckSize = Object.keys(deck).length;

  if (drill) {
    return (
      <MistakeDrillView
        deck={deck}
        cards={mistakeCards}
        scheduler={scheduler}
        now={now}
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
                drillable={mistakesFromReview(review, now())}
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
