import { useMemo } from 'react';
import { loadBuiltinRepertoires } from '../domain/builtins';
import { parsePgn } from '../domain/pgn';
import type { PgnSource, Repertoire } from '../domain/types';

export interface RepertoireEntry {
  rep: Repertoire;
  builtin: boolean;
}

const BUILTINS: RepertoireEntry[] = loadBuiltinRepertoires().map((rep) => ({ rep, builtin: true }));

export function useRepertoires(customs: readonly PgnSource[]): RepertoireEntry[] {
  return useMemo(() => {
    const custom: RepertoireEntry[] = [];
    for (const c of customs) {
      const parsed = parsePgn(c.pgn, c.side, c.name, c.id);
      if (parsed.ok) custom.push({ rep: parsed.value, builtin: false });
    }
    return [...BUILTINS, ...custom];
  }, [customs]);
}
