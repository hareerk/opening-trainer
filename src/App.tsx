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
