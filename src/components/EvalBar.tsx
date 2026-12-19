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
