/** Normalised FEN: board, side to move, castling rights, en passant square (only when an ep capture is legal). */
export type PositionKey = string;

export type Side = 'w' | 'b';

export interface RepertoireNode {
  fen: PositionKey;
  san: string;
  uci: string;
  comment?: string;
  nextFen: PositionKey;
}

export interface Repertoire {
  id: string;
  name: string;
  side: Side;
  startFen: PositionKey;
  movesByFen: Record<PositionKey, RepertoireNode[]>;
}

/** Scheduler state for one position. Written and read only through an `IScheduler`. */
export interface CardProgress {
  positionKey: PositionKey;
  /** Days until recall probability falls to 90% (FSRS stability). 0 while the card is new. */
  stability: number;
  /** FSRS difficulty, 1 (easy) to 10 (hard). 0 while the card is new. */
  difficulty: number;
  /** Reviews so far, lapses included. 0 means new. */
  reps: number;
  lapses: number;
  /** Epoch milliseconds of the last review; 0 if never reviewed. */
  lastReviewAt: number;
  /** Epoch milliseconds. */
  dueAt: number;
}

export type Grade = 'again' | 'hard' | 'good';

export type Mastery = 'new' | 'learning' | 'mastered';

export type CardMap = Record<PositionKey, CardProgress>;

export interface AttemptRecord {
  at: number;
  positionKey: PositionKey;
  firstTry: boolean;
}

export type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };

export interface PgnSource {
  id: string;
  name: string;
  side: Side;
  pgn: string;
}
