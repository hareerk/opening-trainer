import { sideToMove } from './fen';
import type { PositionKey, Repertoire, RepertoireNode, Side } from './types';

export function createRepertoire(id: string, name: string, side: Side, startFen: PositionKey): Repertoire {
  return { id, name, side, startFen, movesByFen: {} };
}

/**
 * Add a move to the repertoire (mutates `rep`; used while building one).
 * Moves are de-duplicated by UCI per position, so transpositions and repeated lines merge.
 * Comments are kept: a new one is appended unless the move already carries it.
 */
export function addMove(rep: Repertoire, node: RepertoireNode): RepertoireNode {
  const list = rep.movesByFen[node.fen] ?? (rep.movesByFen[node.fen] = []);
  const existing = list.find((n) => n.uci === node.uci);
  if (!existing) {
    list.push(node);
    return node;
  }
  if (node.comment && !existing.comment?.includes(node.comment)) {
    existing.comment = existing.comment ? `${existing.comment} ${node.comment}` : node.comment;
  }
  return existing;
}

export function movesAt(rep: Repertoire, key: PositionKey): readonly RepertoireNode[] {
  return rep.movesByFen[key] ?? [];
}

export function isRepertoireMove(rep: Repertoire, key: PositionKey, uci: string): boolean {
  return movesAt(rep, key).some((n) => n.uci === uci);
}

/** Positions where the user is to move and the repertoire has at least one answer: the drillable cards. */
export function userPositions(rep: Repertoire): PositionKey[] {
  return Object.keys(rep.movesByFen).filter(
    (key) => sideToMove(key) === rep.side && rep.movesByFen[key].length > 0,
  );
}

export function countMoves(rep: Repertoire): number {
  return Object.values(rep.movesByFen).reduce((sum, nodes) => sum + nodes.length, 0);
}

/**
 * Guess which side a PGN was written for: the user's side usually has one chosen move per position,
 * while the opponent's side branches. The side with fewer branching positions is the user's; ties favour White.
 */
export function guessUserSide(rep: Repertoire): Side {
  let whiteBranches = 0;
  let blackBranches = 0;
  for (const [key, nodes] of Object.entries(rep.movesByFen)) {
    if (nodes.length < 2) continue;
    if (sideToMove(key) === 'w') whiteBranches++;
    else blackBranches++;
  }
  return blackBranches < whiteBranches ? 'b' : 'w';
}
