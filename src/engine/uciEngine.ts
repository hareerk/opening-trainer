import { EngineAbortError } from '../domain/engine';
import type { ChessEngine, EngineMove, EngineOptions, EngineScore } from '../domain/engine';

/** One line in, one line out. The real transport is a Web Worker; tests use a scripted fake. */
export interface UciTransport {
  send(line: string): void;
  onLine(listener: (line: string) => void): void;
  /** The worker crashed or failed to load. */
  onError?(listener: (message: string) => void): void;
  terminate(): void;
}

export interface UciEngineConfig {
  /** Give up on the handshake after this long (the WASM download is part of it). */
  initTimeoutMs?: number;
  /** Extra time past `movetime` before an unanswered search is stopped, then abandoned. */
  searchGraceMs?: number;
  hashMb?: number;
}

const DEFAULT_ELO_RANGE = { min: 1320, max: 3190 };

type Waiter = (line: string) => void;

/**
 * Drives a UCI engine over a line transport with a strict discipline:
 *  - handshake `uci` → `uciok`, `isready` → `readyok` before anything else;
 *  - one command sequence at a time: a search only starts once the previous one has produced its `bestmove`;
 *  - cancellation sends `stop` and waits for the `bestmove` the engine still owes before moving on;
 *  - `dispose()` quits and terminates the transport.
 * The transport is created lazily by `init()`, so constructing this costs nothing.
 */
export class UciEngine implements ChessEngine {
  private transport: UciTransport | null = null;
  private initPromise: Promise<void> | null = null;
  private waiter: Waiter | null = null;
  private tail: Promise<unknown> = Promise.resolve();
  private disposed = false;
  private eloRange = { ...DEFAULT_ELO_RANGE };
  private limitedElo: number | null | undefined; // undefined: not set yet
  private rejectActive: ((e: Error) => void) | null = null;

  constructor(
    private readonly createTransport: () => UciTransport,
    private readonly config: UciEngineConfig = {},
  ) {}

  init(): Promise<void> {
    if (this.disposed) return Promise.reject(new Error('The engine has been disposed.'));
    this.initPromise ??= this.boot();
    return this.initPromise;
  }

  async getBestMove(fen: string, options: EngineOptions): Promise<EngineMove> {
    const { signal } = options;
    if (signal?.aborted) throw new EngineAbortError();
    await this.raceAbort(this.init(), signal);

    let started = false;
    const task = this.enqueue(async () => {
      if (signal?.aborted) throw new EngineAbortError();
      if (!this.transport) throw new Error('The chess engine stopped; try again.');
      started = true;
      return this.search(fen, options);
    });
    // A search still waiting in the queue is dropped at once; a running one is stopped inside `search`.
    return signal ? this.raceAbort(task, signal, () => !started) : task;
  }

  async dispose(): Promise<void> {
    if (this.disposed) return;
    this.disposed = true;
    this.rejectActive?.(new EngineAbortError('The engine was disposed.'));
    const t = this.transport;
    this.transport = null;
    if (t) {
      try {
        t.send('stop');
        t.send('quit');
      } finally {
        t.terminate();
      }
    }
  }

  // ---- internals ----

  private enqueue<T>(task: () => Promise<T>): Promise<T> {
    const run = this.tail.then(() => {
      if (this.disposed) throw new EngineAbortError('The engine was disposed.');
      return task();
    });
    this.tail = run.catch(() => undefined);
    return run;
  }

  /** Reject as soon as `signal` aborts (when `when()` allows it); otherwise follow `promise`. */
  private raceAbort<T>(promise: Promise<T>, signal?: AbortSignal, when: () => boolean = () => true): Promise<T> {
    if (!signal) return promise;
    return new Promise<T>((resolve, reject) => {
      const onAbort = () => {
        if (when()) reject(new EngineAbortError());
      };
      signal.addEventListener('abort', onAbort, { once: true });
      promise.then(
        (v) => {
          signal.removeEventListener('abort', onAbort);
          resolve(v);
        },
        (e: unknown) => {
          signal.removeEventListener('abort', onAbort);
          reject(e instanceof Error ? e : new Error(String(e)));
        },
      );
    });
  }

  private send(line: string): void {
    this.transport?.send(line);
  }

  /** A dead worker must not linger: drop it so the next request boots a fresh one. */
  private onWorkerError(transport: UciTransport, message: string): void {
    if (this.transport !== transport) return; // a worker we already replaced
    this.transport = null;
    this.initPromise = null;
    this.limitedElo = undefined;
    transport.terminate();
    this.rejectActive?.(new Error(`The chess engine failed: ${message}`));
  }

  private async boot(): Promise<void> {
    const transport = this.createTransport();
    this.transport = transport;
    transport.onLine((line) => this.waiter?.(line));
    transport.onError?.((message) => this.onWorkerError(transport, message));
    const timeoutMs = this.config.initTimeoutMs ?? 30_000;

    try {
      await this.until(
        'uciok',
        (line) => {
          const m = /^option name UCI_Elo type spin default \d+ min (\d+) max (\d+)/.exec(line);
          if (m) this.eloRange = { min: Number(m[1]), max: Number(m[2]) };
          return line.trim() === 'uciok';
        },
        timeoutMs,
        'uci',
      );
      if (this.config.hashMb) this.send(`setoption name Hash value ${this.config.hashMb}`);
      await this.until('readyok', (line) => line.trim() === 'readyok', timeoutMs, 'isready');
    } catch (e) {
      this.initPromise = null;
      this.transport = null;
      transport.terminate();
      throw e;
    }
  }

  /** Send `command`, then resolve with the first line `done` accepts. */
  private until(label: string, done: (line: string) => boolean, timeoutMs: number, command?: string): Promise<string> {
    return new Promise<string>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.waiter = null;
        this.rejectActive = null;
        reject(new Error(`The chess engine did not answer "${label}" in time.`));
      }, timeoutMs);
      const finish = () => {
        clearTimeout(timer);
        this.waiter = null;
        this.rejectActive = null;
      };
      this.rejectActive = (e) => {
        finish();
        reject(e);
      };
      this.waiter = (line) => {
        if (done(line)) {
          finish();
          resolve(line);
        }
      };
      if (command) this.send(command);
    });
  }

  private async search(fen: string, options: EngineOptions): Promise<EngineMove> {
    const { signal, movetimeMs } = options;
    await this.configureStrength(options.elo);
    this.send(`position fen ${fen}`);
    await this.until('readyok', (line) => line.trim() === 'readyok', 10_000, 'isready');
    if (signal?.aborted) throw new EngineAbortError();

    let score: EngineScore | null = null;
    let stopSent = false;
    const stop = () => {
      if (stopSent) return;
      stopSent = true;
      this.send('stop');
    };
    const grace = this.config.searchGraceMs ?? 5_000;
    const watchdog = setTimeout(stop, movetimeMs + grace);
    signal?.addEventListener('abort', stop, { once: true });

    try {
      const line = await this.until(
        'bestmove',
        (l) => {
          const parsed = parseScore(l);
          if (parsed) score = parsed;
          return l.startsWith('bestmove');
        },
        movetimeMs + grace * 2,
        `go movetime ${Math.max(1, Math.round(movetimeMs))}`,
      );
      if (signal?.aborted) throw new EngineAbortError();
      return { bestMove: parseBestMove(line), score };
    } finally {
      clearTimeout(watchdog);
      signal?.removeEventListener('abort', stop);
    }
  }

  private async configureStrength(elo: number | undefined): Promise<void> {
    const target = elo === undefined ? null : Math.min(this.eloRange.max, Math.max(this.eloRange.min, Math.round(elo)));
    if (this.limitedElo === target) return;
    if (target === null) {
      this.send('setoption name UCI_LimitStrength value false');
    } else {
      this.send('setoption name UCI_LimitStrength value true');
      this.send(`setoption name UCI_Elo value ${target}`);
    }
    this.limitedElo = target;
  }
}

/** The score of the principal variation in an `info` line, ignoring bound estimates and other lines. */
export function parseScore(line: string): EngineScore | null {
  if (!line.startsWith('info ') || line.includes('lowerbound') || line.includes('upperbound')) return null;
  if (/\bmultipv (?!1\b)\d+/.test(line)) return null;
  const m = /\bscore (cp|mate) (-?\d+)/.exec(line);
  if (!m) return null;
  return { kind: m[1] === 'cp' ? 'cp' : 'mate', value: Number(m[2]) };
}

export function parseBestMove(line: string): string | null {
  const move = /^bestmove (\S+)/.exec(line)?.[1];
  return !move || move === '(none)' || move === '0000' ? null : move;
}
