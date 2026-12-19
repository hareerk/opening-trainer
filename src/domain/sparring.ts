import { Chess } from 'chess.js';
import type { Square } from 'chess.js';
import { isAbortError, scoreToWhite } from './engine';
import type { ChessEngine, EngineScore } from './engine';
import { fullFenFromKey, toPositionKey } from './fen';
import { resolveUserMove } from './moves';
import type { PromotionPiece } from './moves';
import type { Side } from './types';

export interface SparringConfig {
  /** Where the game starts: a full FEN or a 4-field position key. */
  startFen: string;
  userSide: Side;
  elo: number;
  movetimeMs: number;
  /**
   * Think time for the evaluation shown on the eval bar. While it is your turn the engine analyses the position at
   * full strength (a strength-limited engine reports unreliable scores). Omit to leave the bar alone.
   */
  evalMovetimeMs?: number;
  /** Moves already played to reach `startFen` (for display only, e.g. "1. e4 e5 2. Nf3"). */
  lead?: string;
}

export interface SparringMove {
  ply: number;
  by: 'you' | 'engine';
  san: string;
  uci: string;
  /** Full FEN before and after, so the game can be reviewed move by move. */
  fenBefore: string;
  fenAfter: string;
}

export type DrawReason = 'repetition' | 'fifty-move' | 'insufficient-material' | 'stalemate' | 'other';

export type GameResult =
  | { kind: 'checkmate'; winner: Side }
  | { kind: 'resigned'; winner: Side }
  | { kind: 'draw'; reason: DrawReason };

export type SparringPhase = 'idle' | 'starting' | 'engine-turn' | 'your-turn' | 'over' | 'error';

export interface SparringState {
  phase: SparringPhase;
  config: SparringConfig | null;
  /** Current position, full FEN. */
  fen: string;
  moves: readonly SparringMove[];
  /** Latest engine evaluation, from White's point of view. */
  evalWhite: EngineScore | null;
  result: GameResult | null;
  error: string | null;
  lastMove: { from: string; to: string } | null;
}

export const IDLE_STATE: SparringState = {
  phase: 'idle',
  config: null,
  fen: '',
  moves: [],
  evalWhite: null,
  result: null,
  error: null,
  lastMove: null,
};

type Listener = (state: SparringState) => void;

function resultOf(chess: Chess): GameResult | null {
  if (chess.isCheckmate()) return { kind: 'checkmate', winner: chess.turn() === 'w' ? 'b' : 'w' };
  if (chess.isStalemate()) return { kind: 'draw', reason: 'stalemate' };
  if (chess.isInsufficientMaterial()) return { kind: 'draw', reason: 'insufficient-material' };
  if (chess.isThreefoldRepetition()) return { kind: 'draw', reason: 'repetition' };
  if (chess.isDrawByFiftyMoves()) return { kind: 'draw', reason: 'fifty-move' };
  if (chess.isDraw()) return { kind: 'draw', reason: 'other' };
  return null;
}

/** What the eval bar should show: the last evaluation, or a fixed verdict once the game is decided. */
export function evalForDisplay(state: SparringState): EngineScore | null {
  const r = state.result;
  if (!r) return state.evalWhite;
  if (r.kind === 'draw') return { kind: 'cp', value: 0 };
  return { kind: 'mate', value: r.winner === 'w' ? 1 : -1 };
}

/**
 * The sparring game as a state machine. It owns one chess.js game and talks to a `ChessEngine`; it has no
 * timers and no browser APIs, so tests drive it with `FakeChessEngine` and plain `await`s.
 *
 *   idle → starting → your-turn ⇄ engine-turn → over            (error from any engine call; retry() resumes)
 *
 * Every engine call gets its own AbortController. Changing the Elo, restarting, resigning or disposing aborts the
 * call in flight, and a generation counter makes sure a late answer can never touch the new game.
 */
export class SparringSession {
  private state: SparringState = IDLE_STATE;
  private chess: Chess | null = null;
  private generation = 0;
  private search: AbortController | null = null;
  private evalSearch: AbortController | null = null;
  private readonly listeners = new Set<Listener>();
  private disposed = false;

  constructor(private readonly engine: ChessEngine) {}

  getState(): SparringState {
    return this.state;
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Begin a new game. Resolves once it is your turn, or the engine has replied, or the game ended. */
  async start(config: SparringConfig): Promise<void> {
    if (this.disposed) return;
    const gen = this.beginGeneration();
    const fen = config.startFen.split(' ').length === 4 ? fullFenFromKey(config.startFen) : config.startFen;
    let chess: Chess;
    try {
      chess = new Chess(fen);
    } catch {
      this.set({ ...IDLE_STATE, phase: 'error', config, error: 'That start position is not valid.' });
      return;
    }
    this.chess = chess;
    this.set({ ...IDLE_STATE, phase: 'starting', config: { ...config, startFen: fen }, fen });

    try {
      await this.engine.init();
    } catch (e) {
      if (gen === this.generation) this.fail(e, 'The chess engine could not start.');
      return;
    }
    if (gen !== this.generation) return;

    const finished = resultOf(chess);
    if (finished) {
      this.set({ ...this.state, phase: 'over', result: finished });
      return;
    }
    await this.advance(gen);
  }

  /** Play your move. Returns false, changing nothing, if it is not your turn or the move is illegal. */
  userMove(from: string, to: string, promotion?: PromotionPiece): boolean {
    const chess = this.chess;
    if (!chess || this.state.phase !== 'your-turn' || this.disposed) return false;
    const resolved = resolveUserMove(toPositionKey(chess.fen()), from, to, { promotion });
    if (!resolved) return false;
    const gen = this.generation;
    this.evalSearch?.abort();
    this.apply(chess, resolved.san, 'you');
    void this.advance(gen);
    return true;
  }

  /** Change the engine's strength. If it is thinking, that search is cancelled and redone at the new strength. */
  setElo(elo: number): void {
    const config = this.state.config;
    if (!config || this.disposed || elo === config.elo) return;
    this.state = { ...this.state, config: { ...config, elo } };
    if (this.state.phase === 'engine-turn') {
      const gen = this.beginGeneration();
      this.notify();
      void this.runEngineTurn(gen);
    } else {
      this.notify();
    }
  }

  resign(): void {
    if (this.disposed || !this.chess) return;
    const { phase, config } = this.state;
    if (!config || phase === 'over' || phase === 'idle' || phase === 'error') return;
    this.beginGeneration();
    this.set({ ...this.state, phase: 'over', result: { kind: 'resigned', winner: config.userSide === 'w' ? 'b' : 'w' } });
  }

  /** Abandon the game and go back to the setup screen. */
  reset(): void {
    if (this.disposed) return;
    this.beginGeneration();
    this.chess = null;
    this.set(IDLE_STATE);
  }

  /** Same settings, fresh game. */
  async restart(): Promise<void> {
    const config = this.state.config;
    if (config) await this.start(config);
  }

  /** After an engine error: try the engine's turn again. */
  async retry(): Promise<void> {
    if (this.state.phase !== 'error' || !this.chess || this.disposed) return;
    const gen = this.beginGeneration();
    this.set({ ...this.state, phase: 'starting', error: null });
    try {
      await this.engine.init();
    } catch (e) {
      if (gen === this.generation) this.fail(e, 'The chess engine could not start.');
      return;
    }
    if (gen === this.generation) await this.advance(gen);
  }

  async dispose(): Promise<void> {
    if (this.disposed) return;
    this.disposed = true;
    this.beginGeneration();
    this.listeners.clear();
    await this.engine.dispose();
  }

  // ---- internals ----

  private beginGeneration(): number {
    this.search?.abort();
    this.search = null;
    this.evalSearch?.abort();
    this.evalSearch = null;
    return ++this.generation;
  }

  private set(next: SparringState): void {
    this.state = next;
    this.notify();
  }

  private notify(): void {
    for (const l of [...this.listeners]) l(this.state);
  }

  private fail(error: unknown, fallback: string): void {
    const message = error instanceof Error && error.message ? error.message : fallback;
    this.set({ ...this.state, phase: 'error', error: message });
  }

  /** Decide whose turn it is and, if it is the engine's, play it. */
  private async advance(gen: number): Promise<void> {
    const chess = this.chess;
    const config = this.state.config;
    if (!chess || !config || gen !== this.generation) return;
    const finished = resultOf(chess);
    if (finished) {
      this.set({ ...this.state, phase: 'over', result: finished });
      return;
    }
    if (chess.turn() === config.userSide) {
      this.set({ ...this.state, phase: 'your-turn' });
      void this.updateEval(gen);
      return;
    }
    this.set({ ...this.state, phase: 'engine-turn' });
    await this.runEngineTurn(gen);
  }

  private async runEngineTurn(gen: number): Promise<void> {
    const chess = this.chess;
    const config = this.state.config;
    if (!chess || !config) return;
    const fen = chess.fen();
    const controller = new AbortController();
    this.search = controller;
    let reply;
    try {
      reply = await this.engine.getBestMove(fen, { elo: config.elo, movetimeMs: config.movetimeMs, signal: controller.signal });
    } catch (e) {
      if (gen !== this.generation || isAbortError(e)) return;
      this.fail(e, 'The chess engine stopped answering.');
      return;
    }
    if (gen !== this.generation) return;
    this.search = null;

    const evalWhite = this.state.evalWhite; // the limited-strength search's own score is not shown; see updateEval
    if (!reply.bestMove) {
      this.set({ ...this.state, evalWhite, phase: 'error', error: 'The engine had no move to play.' });
      return;
    }
    const from = reply.bestMove.slice(0, 2) as Square;
    const to = reply.bestMove.slice(2, 4) as Square;
    let san: string;
    try {
      san = chess.move({ from, to, promotion: reply.bestMove[4] }).san;
      chess.undo();
    } catch {
      this.set({ ...this.state, evalWhite, phase: 'error', error: `The engine suggested an illegal move (${reply.bestMove}).` });
      return;
    }
    this.apply(chess, san, 'engine', evalWhite);
    await this.advance(gen);
  }

  /** Refresh the eval bar with a full-strength look at the position while you think. Advisory: failures are ignored. */
  private async updateEval(gen: number): Promise<void> {
    const chess = this.chess;
    const ms = this.state.config?.evalMovetimeMs;
    if (!chess || !ms) return;
    const fen = chess.fen();
    const controller = new AbortController();
    this.evalSearch = controller;
    try {
      const reply = await this.engine.getBestMove(fen, { movetimeMs: ms, signal: controller.signal });
      if (gen !== this.generation || controller.signal.aborted || !reply.score) return;
      this.set({ ...this.state, evalWhite: scoreToWhite(reply.score, chess.turn()) });
    } catch {
      // The bar just keeps its last value.
    } finally {
      if (this.evalSearch === controller) this.evalSearch = null;
    }
  }

  private apply(chess: Chess, san: string, by: 'you' | 'engine', evalWhite: EngineScore | null = this.state.evalWhite): void {
    const fenBefore = chess.fen();
    const move = chess.move(san);
    const record: SparringMove = {
      ply: this.state.moves.length + 1,
      by,
      san: move.san,
      uci: move.lan,
      fenBefore,
      fenAfter: chess.fen(),
    };
    this.set({
      ...this.state,
      fen: chess.fen(),
      moves: [...this.state.moves, record],
      evalWhite,
      lastMove: { from: move.from, to: move.to },
      error: null,
    });
  }
}
