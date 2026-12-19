import { sideToMove } from './fen';
import { movesAt } from './repertoire';
import type { IScheduler } from './scheduler';
import type { CardMap, CardProgress, PositionKey, Repertoire, RepertoireNode } from './types';

export type NodeStatus = 'new' | 'learning' | 'due' | 'mastered';

export interface Transposition {
  /** The other move order that reaches the same position, e.g. "1. Nf3 d5 2. d4". */
  alsoVia: string;
}

/** One move in the outline. Rows are listed depth-first, so `depth` alone gives the indentation. */
export interface OutlineRow {
  id: string;
  depth: number;
  /** "12." for a White move, "12..." for a Black move. */
  label: string;
  san: string;
  node: RepertoireNode;
  /** The moves from the start position that lead here; selecting a row replays this path. */
  path: readonly RepertoireNode[];
  /** Colour of the user's decision this move answers; null for the opponent's moves, which have no card. */
  status: NodeStatus | null;
  /** Set when a different move order reaches this same position. */
  transposition: Transposition | null;
  /** The resulting position was already expanded earlier, so this row has no children beneath it. */
  repeated: boolean;
}

export function cardStatus(card: CardProgress | undefined, scheduler: IScheduler, now: number): NodeStatus {
  const mastery = scheduler.masteryOf(card);
  if (mastery === 'new') return 'new';
  if (scheduler.isDue(card, now)) return 'due';
  return mastery === 'mastered' ? 'mastered' : 'learning';
}

function ply(startBlack: boolean, depth: number): { number: number; white: boolean } {
  const offset = depth + (startBlack ? 1 : 0);
  return { number: Math.floor(offset / 2) + 1, white: offset % 2 === 0 };
}

export function pathText(path: readonly RepertoireNode[], startBlack: boolean): string {
  return path
    .map((n, i) => {
      const p = ply(startBlack, i);
      if (p.white) return `${p.number}. ${n.san}`;
      return i === 0 ? `${p.number}... ${n.san}` : n.san;
    })
    .join(' ');
}

/**
 * Flatten the repertoire graph into an outline for display.
 * A position reached by several move orders is expanded once (at its first arrival); every arrival
 * is marked as a transposition, and later ones are `repeated` so the outline stays finite even with loops.
 */
export function buildOutline(rep: Repertoire, cards: CardMap, scheduler: IScheduler, now: number): OutlineRow[] {
  const startBlack = sideToMove(rep.startFen) === 'b';
  const rows: OutlineRow[] = [];
  const arrivals = new Map<PositionKey, OutlineRow[]>();
  const expanded = new Set<PositionKey>([rep.startFen]);

  const stack: { path: readonly RepertoireNode[] }[] = [];
  const push = (from: PositionKey, parent: readonly RepertoireNode[]) => {
    const moves = movesAt(rep, from);
    for (let i = moves.length - 1; i >= 0; i--) stack.push({ path: [...parent, moves[i]] });
  };
  push(rep.startFen, []);

  while (stack.length > 0) {
    const { path } = stack.pop()!;
    const node = path[path.length - 1];
    const depth = path.length - 1;
    const p = ply(startBlack, depth);
    const userMove = sideToMove(node.fen) === rep.side;
    const repeated = expanded.has(node.nextFen);
    const row: OutlineRow = {
      id: path.map((n) => n.uci).join(' '),
      depth,
      label: p.white ? `${p.number}.` : `${p.number}...`,
      san: node.san,
      node,
      path,
      status: userMove ? cardStatus(cards[node.fen], scheduler, now) : null,
      transposition: null,
      repeated,
    };
    rows.push(row);
    const seen = arrivals.get(node.nextFen);
    if (seen) seen.push(row);
    else arrivals.set(node.nextFen, [row]);
    if (!repeated) {
      expanded.add(node.nextFen);
      push(node.nextFen, path);
    }
  }

  for (const [position, group] of arrivals) {
    if (position === rep.startFen) {
      for (const row of group) row.transposition = { alsoVia: 'the start position' };
      continue;
    }
    if (group.length < 2) continue;
    for (const row of group) {
      const other = group.find((g) => g !== row)!;
      row.transposition = { alsoVia: pathText(other.path, startBlack) };
    }
  }
  return rows;
}
