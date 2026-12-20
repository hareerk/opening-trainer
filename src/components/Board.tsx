import { useState } from 'react';
import type { CSSProperties } from 'react';
import { Chessboard } from 'react-chessboard';
import type { Arrow, ChessboardOptions } from 'react-chessboard';
import { fullFenFromKey } from '../domain/fen';
import type { PositionKey } from '../domain/types';

export interface BoardProps {
  position: PositionKey;
  orientation: 'white' | 'black';
  /** Called with a drop or a click-to-move. Return true if the move was accepted. Omit for a read-only board. */
  onMove?: (from: string, to: string) => boolean;
  squareStyles?: Record<string, CSSProperties>;
  arrows?: Arrow[];
}

const SELECTED: CSSProperties = { boxShadow: 'inset 0 0 0 4px rgba(242, 193, 78, 0.95)' };

export function Board({ position, orientation, onMove, squareStyles = {}, arrows = [] }: BoardProps) {
  const [selected, setSelected] = useState<string | null>(null);
  const [seen, setSeen] = useState(position);
  if (seen !== position) {
    // The board changed under us (opponent reply, navigation, reset): drop the click-to-move highlight.
    setSeen(position);
    setSelected(null);
  }
  const styles = selected ? { ...squareStyles, [selected]: { ...squareStyles[selected], ...SELECTED } } : squareStyles;

  const options: ChessboardOptions = {
    id: 'trainer-board',
    position: fullFenFromKey(position),
    boardOrientation: orientation,
    allowDragging: onMove !== undefined,
    allowDrawingArrows: false,
    animationDurationInMs: 180,
    squareStyles: styles,
    arrows,
    lightSquareStyle: { backgroundColor: '#ecd9b5' },
    darkSquareStyle: { backgroundColor: '#a8764b' },
    onPieceDrop: ({ sourceSquare, targetSquare }) => {
      setSelected(null);
      if (!onMove || targetSquare === null) return false;
      return onMove(sourceSquare, targetSquare);
    },
    onSquareClick: ({ piece, square }) => {
      if (!onMove) return;
      if (selected === square) {
        setSelected(null);
        return;
      }
      if (selected) {
        const accepted = onMove(selected, square);
        if (accepted || !piece) {
          setSelected(null);
          return;
        }
      }
      setSelected(piece ? square : null);
    },
  };

  return (
    <div className="board">
      <Chessboard options={options} />
    </div>
  );
}
