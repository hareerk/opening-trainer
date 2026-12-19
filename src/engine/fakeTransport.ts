import type { UciTransport } from './uciEngine';

export interface FakeTransportConfig {
  /** Reply to `uci` with these option lines before `uciok`. */
  options?: string[];
  /** Never answer `uci` (to test the handshake timeout). */
  silent?: boolean;
  /** Searches wait for `finishSearch()`; otherwise `go` answers at once. */
  holdSearches?: boolean;
  /** Never react to `stop` (a hung engine). */
  ignoreStop?: boolean;
  /** `info`/`bestmove` lines for each search, in order; the last entry repeats. */
  searches?: { info?: string[]; bestmove: string }[];
}

/** A scripted UCI engine: records every command and answers the way Stockfish does. */
export class FakeUciTransport implements UciTransport {
  readonly sent: string[] = [];
  terminated = false;
  private listener: ((line: string) => void) | null = null;
  private errorListener: ((message: string) => void) | null = null;
  private searching: { bestmove: string; info: string[] } | null = null;
  private searchIndex = 0;

  constructor(private readonly config: FakeTransportConfig = {}) {}

  onLine(listener: (line: string) => void): void {
    this.listener = listener;
  }

  onError(listener: (message: string) => void): void {
    this.errorListener = listener;
  }

  /** Simulate the worker dying. */
  crash(message: string): void {
    this.errorListener?.(message);
  }

  private emit(line: string): void {
    queueMicrotask(() => this.listener?.(line));
  }

  send(line: string): void {
    this.sent.push(line);
    if (line === 'uci') {
      if (this.config.silent) return;
      for (const o of this.config.options ?? ['option name UCI_Elo type spin default 1320 min 1320 max 3190']) this.emit(o);
      this.emit('uciok');
    } else if (line === 'isready') {
      this.emit('readyok');
    } else if (line.startsWith('go ')) {
      const scripts = this.config.searches ?? [{ info: ['info depth 10 multipv 1 score cp 25 pv e2e4'], bestmove: 'bestmove e2e4' }];
      const script = scripts[Math.min(this.searchIndex++, scripts.length - 1)];
      this.searching = { bestmove: script.bestmove, info: script.info ?? [] };
      if (!this.config.holdSearches) this.finishSearch();
    } else if (line === 'stop') {
      if (this.searching && !this.config.ignoreStop) this.finishSearch();
    }
  }

  /** Emit the search's info lines and bestmove. */
  finishSearch(): void {
    const s = this.searching;
    if (!s) return;
    this.searching = null;
    for (const i of s.info) this.emit(i);
    this.emit(s.bestmove);
  }

  get searchingNow(): boolean {
    return this.searching !== null;
  }

  terminate(): void {
    this.terminated = true;
  }
}
