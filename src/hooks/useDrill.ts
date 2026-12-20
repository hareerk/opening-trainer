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
  now: () => number,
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
  const nowRef = useRef(now); // read at step time, so shifting the clock does not restart a round
  nowRef.current = now;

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
    const step = nextStep(rep, key, cardsRef.current, nowRef.current(), scheduler, visited.current);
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
