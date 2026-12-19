import { describe, expect, it } from 'vitest';
import { START_KEY } from './fen';
import { parsePgn } from './pgn';
import { checkRepertoireIntegrity } from './repertoireIntegrity';
import type { Repertoire } from './types';

function good(): Repertoire {
  const r = parsePgn('1. e4 e5 (1... c5) 2. Nf3 Nc6 3. Bc4 Nf6 4. O-O', 'w', 'T');
  if (!r.ok) throw new Error(r.error.message);
  return r.value;
}

const kinds = (rep: Repertoire) => checkRepertoireIntegrity(rep).map((i) => i.kind);

describe('checkRepertoireIntegrity', () => {
  it('finds nothing wrong with a parsed repertoire', () => {
    expect(checkRepertoireIntegrity(good())).toEqual([]);
  });

  it('flags a move that is illegal where it is stored', () => {
    const rep = good();
    rep.movesByFen[START_KEY][0].san = 'e5';
    expect(kinds(rep)).toContain('illegal-san');
  });

  it('flags an ambiguous or sloppy SAN', () => {
    const rep = good();
    rep.movesByFen[START_KEY][0].san = 'Nf3';
    rep.movesByFen[START_KEY][0].uci = 'g1f3';
    expect(kinds(rep)).toContain('next-fen-mismatch');
  });

  it('flags a wrong UCI', () => {
    const rep = good();
    rep.movesByFen[START_KEY][0].uci = 'e2e3';
    expect(kinds(rep)).toContain('uci-mismatch');
  });

  it('flags a wrong resulting position', () => {
    const rep = good();
    rep.movesByFen[START_KEY][0].nextFen = START_KEY;
    expect(kinds(rep)).toContain('next-fen-mismatch');
  });

  it('flags duplicate moves and key mismatches', () => {
    const rep = good();
    rep.movesByFen[START_KEY].push({ ...rep.movesByFen[START_KEY][0] });
    expect(kinds(rep)).toContain('duplicate-uci');
    rep.movesByFen[START_KEY][0].fen = 'x';
    expect(kinds(rep)).toContain('key-mismatch');
  });

  it('flags positions that cannot be reached from the start', () => {
    const rep = good();
    rep.movesByFen['4k3/8/8/8/8/8/8/4K3 w - -'] = [];
    expect(kinds(rep)).toContain('unreachable');
  });

  it('flags a bad start position', () => {
    const rep = good();
    rep.startFen = 'garbage w - -';
    expect(kinds(rep)).toEqual(['bad-start']);
  });
});
