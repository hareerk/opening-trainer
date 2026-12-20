interface Props {
  offsetDays: number;
  onShift: (days: number) => void;
  onReset: () => void;
}

/** Fast-forwards the app's clock so spaced repetition can be shown live. Nothing is saved; a reload resets it. */
export function DemoClock({ offsetDays, onShift, onReset }: Props) {
  const shifted = offsetDays > 0;
  return (
    <details className={shifted ? 'demo-clock shifted' : 'demo-clock'}>
      <summary>{shifted ? `Demo clock +${offsetDays}d` : 'Demo clock'}</summary>
      <div className="demo-clock-body">
        <button type="button" className="btn" aria-label="Advance the demo clock by one day" onClick={() => onShift(1)}>
          +1d
        </button>
        <button type="button" className="btn" aria-label="Advance the demo clock by seven days" onClick={() => onShift(7)}>
          +7d
        </button>
        {shifted && (
          <button type="button" className="btn" aria-label="Reset the demo clock to now" onClick={onReset}>
            Reset
          </button>
        )}
        <span className="mute" aria-live="polite">
          {shifted ? `Showing ${offsetDays} day${offsetDays === 1 ? '' : 's'} from now` : 'Showing today'}
        </span>
      </div>
    </details>
  );
}
