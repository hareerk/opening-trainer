import { chessFromKey, START_KEY, toPositionKey } from './fen';
import { applySan } from './moves';
import { addMove, createRepertoire } from './repertoire';
import type { PositionKey, Repertoire, RepertoireNode, Result, Side } from './types';

export type PgnErrorKind =
  | 'empty'
  | 'illegal-move'
  | 'unbalanced-parens'
  | 'unterminated-comment'
  | 'unterminated-header'
  | 'variation-without-move'
  | 'invalid-fen';

export interface PgnError {
  kind: PgnErrorKind;
  message: string;
  /** Plies played in the line where the error happened (0 = before the first move). */
  ply?: number;
  token?: string;
}

export type PgnToken =
  | { type: 'header'; name: string; value: string }
  | { type: 'comment'; text: string }
  | { type: 'open' }
  | { type: 'close' }
  | { type: 'move'; text: string }
  | { type: 'result'; text: string };

/** Sticky, so a header is matched in place instead of copying the rest of the text. */
const HEADER_RE = /\[\s*(\w+)\s+"((?:[^"\\]|\\.)*)"\s*\]/y;

/** Lichess embeds machine commands like [%clk 0:03:00], [%eval 0.3], [%csl Gb4], [%cal Ge2e4]; keep only the prose. */
function cleanComment(raw: string): string {
  return raw.replace(/\[%[^\]]*\]/g, ' ').replace(/\s+/g, ' ').trim();
}

const RESULTS = new Set(['1-0', '0-1', '1/2-1/2', '*']);

function fail<T>(error: PgnError): Result<T, PgnError> {
  return { ok: false, error };
}

/** `0-0` (zeros) is common in hand-written PGN; chess.js only knows the letter O. */
function normaliseCastling(token: string): string {
  return token.replace(/^0-0-0/, 'O-O-O').replace(/^0-0/, 'O-O');
}

/** Turn one whitespace-delimited word into a SAN token, or null for move numbers, NAGs, annotations. */
function wordToMove(word: string): string | null {
  if (/^\$\d+$/.test(word) || /^[!?]+$/.test(word) || /^\.+$/.test(word)) return null;
  const withoutNumber = word.replace(/^\d+\.+/, '');
  if (withoutNumber === '' || /^\d+$/.test(withoutNumber)) return null;
  return normaliseCastling(withoutNumber.replace(/[!?]+$/, ''));
}

export function tokenizePgn(text: string): Result<PgnToken[], PgnError> {
  const tokens: PgnToken[] = [];
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    if (/\s/.test(ch)) {
      i++;
    } else if (ch === '{') {
      const end = text.indexOf('}', i + 1);
      if (end < 0) return fail({ kind: 'unterminated-comment', message: 'A { comment is never closed.' });
      tokens.push({ type: 'comment', text: cleanComment(text.slice(i + 1, end)) });
      i = end + 1;
    } else if (ch === ';') {
      const end = text.indexOf('\n', i);
      i = end < 0 ? text.length : end + 1;
    } else if (ch === '%' && (i === 0 || text[i - 1] === '\n')) {
      const end = text.indexOf('\n', i);
      i = end < 0 ? text.length : end + 1;
    } else if (ch === '[') {
      HEADER_RE.lastIndex = i;
      const m = HEADER_RE.exec(text);
      if (!m) return fail({ kind: 'unterminated-header', message: 'A [tag "value"] header is malformed.' });
      tokens.push({ type: 'header', name: m[1], value: m[2] });
      i += m[0].length;
    } else if (ch === '(') {
      tokens.push({ type: 'open' });
      i++;
    } else if (ch === ')') {
      tokens.push({ type: 'close' });
      i++;
    } else {
      let j = i;
      while (j < text.length && !/[\s(){};]/.test(text[j])) j++;
      const word = text.slice(i, j);
      if (RESULTS.has(word)) {
        tokens.push({ type: 'result', text: word });
      } else {
        const move = wordToMove(word);
        if (move) tokens.push({ type: 'move', text: move });
      }
      i = j;
    }
  }
  return { ok: true, value: tokens };
}

interface Line {
  cur: PositionKey;
  /** Position before the last move: where a variation of that move starts. */
  prev: PositionKey | null;
  ply: number;
  /** The last move played, so a following comment can attach to it. */
  last: RepertoireNode | null;
  /** Comment seen before the first move of this line (a chapter or variation intro). */
  pending: string;
}

function startKeyFromHeaders(headers: Record<string, string>): Result<PositionKey, PgnError> {
  const fen = headers.FEN;
  if (fen === undefined) return { ok: true, value: START_KEY };
  try {
    const key = toPositionKey(fen);
    chessFromKey(key);
    return { ok: true, value: key };
  } catch {
    return fail({ kind: 'invalid-fen', message: `The [FEN "${fen}"] header is not a valid position.` });
  }
}

/** Parse a PGN (with nested variations) into a repertoire for `side`. Every move is validated by chess.js. */
export function parsePgn(text: string, side: Side, name: string, id = name): Result<Repertoire, PgnError> {
  const tokenized = tokenizePgn(text);
  if (!tokenized.ok) return tokenized;
  const tokens = tokenized.value;

  let headers: Record<string, string> = {};
  for (const t of tokens) {
    if (t.type === 'header') headers[t.name] = t.value;
    else break;
  }
  const start = startKeyFromHeaders(headers);
  if (!start.ok) return start;

  const rep = createRepertoire(id, name, side, start.value);
  let line: Line = { cur: start.value, prev: null, ply: 0, last: null, pending: '' };
  const stack: Line[] = [];
  let sawMovetext = false;
  let movesAdded = 0;

  for (const t of tokens) {
    if (t.type === 'header') {
      if (sawMovetext) {
        // A new game in the same file: restart from the shared start position.
        if (stack.length > 0) return fail({ kind: 'unbalanced-parens', message: 'A variation is still open at the end of a game.' });
        headers = {};
        sawMovetext = false;
        line = { cur: start.value, prev: null, ply: 0, last: null, pending: '' };
      }
      headers[t.name] = t.value;
      if (t.name === 'FEN') {
        const again = startKeyFromHeaders(headers);
        if (!again.ok) return again;
        if (again.value !== start.value) {
          return fail({ kind: 'invalid-fen', message: 'All games in one file must share the same start position.' });
        }
      }
    } else if (t.type === 'result') {
      if (stack.length > 0) return fail({ kind: 'unbalanced-parens', message: 'A variation is still open at the end of a game.' });
      line = { cur: start.value, prev: null, ply: 0, last: null, pending: '' };
    } else if (t.type === 'comment') {
      if (t.text) {
        if (line.last) line.last.comment = line.last.comment ? `${line.last.comment} ${t.text}` : t.text;
        else line.pending = line.pending ? `${line.pending} ${t.text}` : t.text;
      }
    } else if (t.type === 'open') {
      sawMovetext = true;
      if (!line.prev) {
        return fail({ kind: 'variation-without-move', message: 'A ( variation must follow a move.', ply: line.ply });
      }
      stack.push(line);
      line = { cur: line.prev, prev: null, ply: line.ply - 1, last: null, pending: '' };
    } else if (t.type === 'close') {
      const outer = stack.pop();
      if (!outer) return fail({ kind: 'unbalanced-parens', message: 'A ) has no matching (.', ply: line.ply });
      line = outer;
    } else {
      sawMovetext = true;
      const played = applySan(line.cur, t.text);
      if (!played) {
        return fail({
          kind: 'illegal-move',
          message: `"${t.text}" is not a legal, unambiguous move after ${line.ply} ply.`,
          ply: line.ply + 1,
          token: t.text,
        });
      }
      const node = addMove(rep, {
        fen: line.cur,
        san: played.san,
        uci: played.uci,
        nextFen: played.nextFen,
      });
      movesAdded++;
      if (line.pending && !node.comment?.includes(line.pending)) {
        node.comment = node.comment ? `${line.pending} ${node.comment}` : line.pending;
      }
      line = { cur: played.nextFen, prev: line.cur, ply: line.ply + 1, last: node, pending: '' };
    }
  }

  if (stack.length > 0) return fail({ kind: 'unbalanced-parens', message: 'A ( variation is never closed.' });
  if (movesAdded === 0) return fail({ kind: 'empty', message: 'No moves were found in that PGN.' });
  return { ok: true, value: rep };
}
