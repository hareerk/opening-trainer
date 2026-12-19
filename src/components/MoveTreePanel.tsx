import type { NodeStatus, OutlineRow } from '../domain/outline';
import type { RepertoireNode } from '../domain/types';

interface Props {
  rows: readonly OutlineRow[];
  /** Id of the row for the position currently on the board, if it is in the outline. */
  selectedId: string | null;
  onSelect: (path: readonly RepertoireNode[]) => void;
}

const STATUS_LABEL: Record<NodeStatus, string> = {
  new: 'New',
  learning: 'Learning',
  due: 'Due',
  mastered: 'Mastered',
};
const LEGEND: NodeStatus[] = ['new', 'learning', 'due', 'mastered'];

export function MoveTreePanel({ rows, selectedId, onSelect }: Props) {
  return (
    <section className="panel stack">
      <h3>Move tree</h3>
      <ul className="legend" aria-label="Colour key">
        {LEGEND.map((s) => (
          <li key={s}>
            <span className={`dot ${s}`} />
            {STATUS_LABEL[s]}
          </li>
        ))}
        <li className="mute">Your moves are coloured; the opponent's are plain.</li>
      </ul>
      <ul className="tree" aria-label="Repertoire move tree">
        {rows.map((row) => {
          const selected = row.id === selectedId;
          const cls = ['tree-row', row.status ?? 'opponent', selected ? 'selected' : ''].filter(Boolean).join(' ');
          return (
            <li key={row.id} style={{ paddingLeft: `${Math.min(row.depth, 14) * 14}px` }}>
              <button
                type="button"
                className={cls}
                aria-current={selected ? 'true' : undefined}
                onClick={() => onSelect(row.path)}
              >
                <span className="tree-no">{row.label}</span>
                <span className="tree-san">{row.san}</span>
                {row.status && <span className={`tag ${row.status}`}>{STATUS_LABEL[row.status]}</span>}
                {row.transposition && (
                  <span className="badge" title={`Also reached by ${row.transposition.alsoVia}`}>
                    Transposition
                  </span>
                )}
                {row.repeated && <span className="mute tree-note">continues with {row.transposition?.alsoVia}</span>}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
