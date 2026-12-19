import { chessFromKey, sideToMove, toPositionKey } from './fen';
import { applySan } from './moves';
import type { PositionKey, Repertoire } from './types';

export type IntegrityKind =
  | 'bad-start'
  | 'key-mismatch'
  | 'illegal-san'
  | 'uci-mismatch'
  | 'next-fen-mismatch'
  | 'duplicate-uci'
  | 'turn-not-alternating'
  | 'unreachable';

export interface IntegrityIssue {
  kind: IntegrityKind;
  key: PositionKey;
  san?: string;
  detail: string;
}

/**
 * Re-check every stored move against chess.js, independent of how the repertoire was built.
 * An empty result means: every move is legal where it is stored, its UCI and resulting position are
 * what chess.js says, no position repeats a move, and everything is reachable from the start.
 */
export function checkRepertoireIntegrity(rep: Repertoire): IntegrityIssue[] {
  const issues: IntegrityIssue[] = [];
  try {
    chessFromKey(rep.startFen);
  } catch {
    return [{ kind: 'bad-start', key: rep.startFen, detail: 'startFen is not a valid position.' }];
  }

  for (const [key, nodes] of Object.entries(rep.movesByFen)) {
    const seen = new Set<string>();
    for (const node of nodes) {
      const at = { key, san: node.san };
      if (node.fen !== key) {
        issues.push({ kind: 'key-mismatch', ...at, detail: `Stored under a different key than node.fen (${node.fen}).` });
      }
      if (seen.has(node.uci)) issues.push({ kind: 'duplicate-uci', ...at, detail: `${node.uci} appears twice.` });
      seen.add(node.uci);

      const played = applySan(key, node.san);
      if (!played) {
        issues.push({ kind: 'illegal-san', ...at, detail: `${node.san} is not legal or is ambiguous here.` });
        continue;
      }
      if (played.uci !== node.uci) {
        issues.push({ kind: 'uci-mismatch', ...at, detail: `Expected ${played.uci}, stored ${node.uci}.` });
      }
      if (played.nextFen !== node.nextFen || toPositionKey(node.nextFen) !== node.nextFen) {
        issues.push({ kind: 'next-fen-mismatch', ...at, detail: `chess.js gives ${played.nextFen}.` });
      }
      if (sideToMove(played.nextFen) === sideToMove(key)) {
        issues.push({ kind: 'turn-not-alternating', ...at, detail: 'The same side is to move afterwards.' });
      }
    }
  }

  const reached = new Set<PositionKey>([rep.startFen]);
  const queue: PositionKey[] = [rep.startFen];
  while (queue.length > 0) {
    const key = queue.pop()!;
    for (const n of rep.movesByFen[key] ?? []) {
      if (!reached.has(n.nextFen)) {
        reached.add(n.nextFen);
        queue.push(n.nextFen);
      }
    }
  }
  for (const key of Object.keys(rep.movesByFen)) {
    if (!reached.has(key)) issues.push({ kind: 'unreachable', key, detail: 'Not reachable from startFen.' });
  }
  return issues;
}
