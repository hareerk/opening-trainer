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
