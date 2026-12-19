import { describe, expect, it } from 'vitest';

/** Every source file as text. `import.meta.glob` keeps this free of Node types and extra dependencies. */
const files = import.meta.glob<string>('./**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true });

const GLOBALS = /(?<![.\w$])(window|document|localStorage|sessionStorage|navigator|location|indexedDB|Worker|self)\b/g;
const REACT = /^react($|\/|-)/;

interface Rule {
  folder: string;
  /** Package imports allowed in production code (tests may also use vitest). */
  packages: RegExp[];
  /** Local folders this layer must not depend on. */
  noLayers: string[];
  noReact: boolean;
  noGlobals: boolean;
  /** Files exempt from the globals ban. */
  globalsOk?: string[];
}

const RULES: Rule[] = [
  { folder: 'domain', packages: [/^chess\.js$/], noLayers: ['components', 'hooks', 'engine', 'storage', 'App'], noReact: true, noGlobals: true },
  { folder: 'engine', packages: [/^stockfish\//], noLayers: ['components', 'hooks', 'storage', 'App'], noReact: true, noGlobals: false },
  { folder: 'storage', packages: [], noLayers: ['components', 'hooks', 'engine', 'App'], noReact: true, noGlobals: true, globalsOk: ['browserStore.ts'] },
];

const stripComments = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:\w'"`])\/\/.*$/gm, '$1');
const stripStrings = (s: string) => s.replace(/'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`/g, '""');
export const importsOf = (src: string): string[] =>
  [...stripComments(src).matchAll(/(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)].map((m) => m[1]);
export const globalsOf = (src: string): string[] => [...stripStrings(stripComments(src)).matchAll(GLOBALS)].map((m) => m[1]);

/** Every broken rule in `src`, which lives in `src/<folder>/<name>`. */
function violations(rule: Rule, name: string, src: string): string[] {
  const isTest = /\.(test|contract)\.tsx?$/.test(name);
  const found: string[] = [];
  for (const spec of importsOf(src)) {
    // Only `../x` leaves the folder; `./engine` is a sibling file (domain/engine.ts), not the engine layer.
    const layer = spec.startsWith('../') ? spec.split('/').filter((p) => p !== '..')[0].replace(/\.tsx?$/, '') : null;
    if (rule.noReact && REACT.test(spec)) found.push(`imports ${spec}`);
    else if (layer && rule.noLayers.includes(layer)) found.push(`imports ../${layer} (${spec})`);
    else if (!spec.startsWith('.') && !REACT.test(spec) && !(isTest && spec === 'vitest') && !rule.packages.some((p) => p.test(spec))) {
      found.push(`imports package ${spec}`);
    }
  }
  if (rule.noGlobals && !isTest && !rule.globalsOk?.includes(name)) for (const g of new Set(globalsOf(src))) found.push(`uses ${g}`);
  return found;
}

describe('architecture boundaries', () => {
  for (const rule of RULES) {
    const mine = Object.entries(files).filter(([p]) => p.startsWith(`./${rule.folder}/`));

    it(`src/${rule.folder} has files to check`, () => expect(mine.length).toBeGreaterThan(0));

    it(`src/${rule.folder} keeps to its layer`, () => {
      const broken = mine.flatMap(([path, src]) => violations(rule, path.split('/').pop()!, src).map((v) => `${path} ${v}`));
      expect(broken).toEqual([]);
    });
  }

  it('catches what it is meant to catch', () => {
    const domain = RULES[0];
    expect(violations(domain, 'x.ts', "import React from 'react';")).toEqual(['imports react']);
    expect(violations(domain, 'x.ts', "import { useStore } from '../hooks/useStore';")).toEqual(['imports ../hooks (../hooks/useStore)']);
    expect(violations(domain, 'x.ts', "import { z } from 'zod';")).toEqual(['imports package zod']);
    expect(violations(domain, 'x.ts', "const v = localStorage.getItem('k');")).toEqual(['uses localStorage']);
    expect(violations(domain, 'x.ts', 'const w = window.innerWidth;')).toEqual(['uses window']);
    expect(violations(domain, 'x.test.ts', "import { it } from 'vitest'; localStorage.clear();")).toEqual([]);
    expect(violations(domain, 'x.ts', "import { Chess } from 'chess.js'; import { a } from './fen';")).toEqual([]);
    expect(violations(domain, 'x.ts', "// a Web Worker, window, localStorage\nconst s = 'location';")).toEqual([]);
    expect(violations(domain, 'x.ts', "const e = import('react');")).toEqual(['imports react']);
    expect(violations(domain, 'x.ts', "import { ChessEngine } from './engine';")).toEqual([]);
    expect(violations(RULES[2], 'x.ts', "import { s } from '../domain/serialize'; import { e } from '../engine/uciEngine';")).toEqual(['imports ../engine (../engine/uciEngine)']);
  });
});
