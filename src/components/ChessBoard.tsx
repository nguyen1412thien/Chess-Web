import React, { useMemo, useRef, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import type { Side } from '../types/chess';
import { ChessPiece, type PieceCode } from './ChessPiece';

interface ChessBoardProps {
  fen: string;
  orientation: Side;
  localSide?: Side;
  canMove: boolean;
  inCheck: boolean;
  lastMove?: { from: string; to: string } | null;
  onMove: (uci: string) => void;
}

type PromotionPiece = 'q' | 'r' | 'b' | 'n';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'] as const;

const PROMOTION_LABELS: Array<{ code: PromotionPiece; label: string }> = [
  { code: 'q', label: 'Hậu' },
  { code: 'r', label: 'Xe' },
  { code: 'b', label: 'Tượng' },
  { code: 'n', label: 'Mã' },
];

export const ChessBoard: React.FC<ChessBoardProps> = ({
  fen,
  orientation,
  localSide,
  canMove,
  inCheck,
  lastMove,
  onMove,
}) => {
  const boardRef = useRef<HTMLDivElement | null>(null);
  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<{ from: Square; to: Square } | null>(null);
  const [dragState, setDragState] = useState<{
    from: Square;
    piece: PieceCode;
    x: number;
    y: number;
    moved: boolean;
  } | null>(null);

  const chess = useMemo(() => {
    const c = new Chess();
    try {
      c.load(fen);
    } catch {
      // Fallback to starting position if FEN is temporarily invalid
    }
    return c;
  }, [fen]);

  const board = chess.board();
  const displayRanks = useMemo(
    () => (orientation === 'white' ? RANKS : [...RANKS].reverse()),
    [orientation],
  );
  const displayFiles = useMemo(
    () => (orientation === 'white' ? FILES : [...FILES].reverse()),
    [orientation],
  );

  // Find king square in check
  const checkedKingSquare = useMemo(() => {
    if (!inCheck) return null;
    const turnColor = chess.turn();
    for (let r = 0; r < 8; r++) {
      for (let f = 0; f < 8; f++) {
        const cell = board[r][f];
        if (cell && cell.type === 'k' && cell.color === turnColor) {
          return `${FILES[f]}${8 - r}` as Square;
        }
      }
    }
    return null;
  }, [board, chess, inCheck]);

  const legalMovesFromSelected = useMemo(() => {
    if (!selectedSquare || !canMove) return new Map<Square, { isCapture: boolean; isPromotion: boolean }>();
    const moves = chess.moves({ square: selectedSquare, verbose: true });
    const map = new Map<Square, { isCapture: boolean; isPromotion: boolean }>();
    for (const m of moves) {
      map.set(m.to, {
        isCapture: Boolean(m.captured) || m.isEnPassant(),
        isPromotion: Boolean(m.promotion),
      });
    }
    return map;
  }, [chess, selectedSquare, canMove]);

  const localColorChar = localSide === 'white' ? 'w' : localSide === 'black' ? 'b' : null;

  const tryExecuteMove = (from: Square, to: Square) => {
    const moves = chess.moves({ square: from, verbose: true }).filter((m) => m.to === to);
    if (moves.length === 0) {
      return false;
    }
    const hasPromotion = moves.some((m) => Boolean(m.promotion));
    if (hasPromotion) {
      setPendingPromotion({ from, to });
      setSelectedSquare(null);
      return true;
    }
    setSelectedSquare(null);
    onMove(`${from}${to}`);
    return true;
  };

  const getPieceAtSquare = (sq: Square): PieceCode | null => {
    const fileIdx = FILES.indexOf(sq[0] as (typeof FILES)[number]);
    const rankIdx = 8 - Number(sq[1]);
    if (fileIdx < 0 || rankIdx < 0 || rankIdx > 7) return null;
    const cell = board[rankIdx]?.[fileIdx];
    if (!cell) return null;
    return `${cell.color}${cell.type.toUpperCase()}` as PieceCode;
  };

  const squareFromPointer = (clientX: number, clientY: number): Square | null => {
    const el = boardRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (clientX < rect.left || clientX > rect.right || clientY < rect.top || clientY > rect.bottom) {
      return null;
    }
    const col = Math.floor(((clientX - rect.left) / rect.width) * 8);
    const row = Math.floor(((clientY - rect.top) / rect.height) * 8);
    if (col < 0 || col > 7 || row < 0 || row > 7) return null;
    const file = displayFiles[col];
    const rank = displayRanks[row];
    return `${file}${rank}` as Square;
  };

  const handleSquareClick = (sq: Square) => {
    if (!canMove || pendingPromotion) return;

    if (selectedSquare) {
      if (selectedSquare === sq) {
        setSelectedSquare(null);
        return;
      }
      if (legalMovesFromSelected.has(sq)) {
        tryExecuteMove(selectedSquare, sq);
        return;
      }
    }

    const piece = getPieceAtSquare(sq);
    if (piece && localColorChar && piece[0] === localColorChar) {
      setSelectedSquare(sq);
    } else {
      setSelectedSquare(null);
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>, sq: Square) => {
    if (!canMove || pendingPromotion) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;

    const piece = getPieceAtSquare(sq);
    if (!piece || !localColorChar || piece[0] !== localColorChar) {
      return;
    }

    // Select square immediately so legal moves highlight
    setSelectedSquare(sq);
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragState({
      from: sq,
      piece,
      x: e.clientX,
      y: e.clientY,
      moved: false,
    });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragState) return;
    const dx = Math.abs(e.clientX - dragState.x);
    const dy = Math.abs(e.clientY - dragState.y);
    setDragState((prev) =>
      prev
        ? {
            ...prev,
            x: e.clientX,
            y: e.clientY,
            moved: prev.moved || dx > 4 || dy > 4,
          }
        : null,
    );
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragState) return;
    const targetSq = squareFromPointer(e.clientX, e.clientY);
    const { from, moved } = dragState;
    setDragState(null);

    if (moved && targetSq && targetSq !== from) {
      tryExecuteMove(from, targetSq);
    }
  };

  const handlePromotionSelect = (promo: PromotionPiece) => {
    if (!pendingPromotion) return;
    const { from, to } = pendingPromotion;
    setPendingPromotion(null);
    onMove(`${from}${to}${promo}`);
  };

  const promoColorChar = localSide === 'black' ? 'b' : 'w';

  return (
    <div className="relative w-full aspect-square select-none touch-none">
      <div
        ref={boardRef}
        className="grid grid-cols-8 grid-rows-8 w-full h-full rounded-xl overflow-hidden shadow-[0_20px_50px_rgba(0,0,0,0.65)] ring-1 ring-[#D4A359]/25"
      >
        {displayRanks.map((rank, rIdx) =>
          displayFiles.map((file, fIdx) => {
            const sq = `${file}${rank}` as Square;
            const fileIndex = FILES.indexOf(file);
            const rankNumber = Number(rank);
            const isLight = (fileIndex + rankNumber) % 2 === 1;
            const piece = getPieceAtSquare(sq);
            const isSelected = selectedSquare === sq;
            const isLastMove = lastMove?.from === sq || lastMove?.to === sq;
            const isCheckedKing = checkedKingSquare === sq;
            const legalInfo = legalMovesFromSelected.get(sq);
            const isDraggingSource = dragState?.moved && dragState.from === sq;

            let bgClass = isLight ? 'bg-[#F0D9B5]' : 'bg-[#B58863]';
            if (isLastMove) {
              bgClass = isLight ? 'bg-[#F2DC84]' : 'bg-[#C7A84A]';
            }
            if (isSelected) {
              bgClass = isLight ? 'bg-[#E6C25A]' : 'bg-[#C99D3B]';
            }

            const coordColor = isLight ? 'text-[#8C6239]' : 'text-[#F0D9B5]';

            return (
              <div
                key={sq}
                onClick={() => handleSquareClick(sq)}
                onPointerDown={(e) => handlePointerDown(e, sq)}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={() => setDragState(null)}
                className={`relative flex items-center justify-center ${bgClass} ${
                  canMove && piece && localColorChar && piece[0] === localColorChar
                    ? 'cursor-grab active:cursor-grabbing'
                    : legalInfo
                      ? 'cursor-pointer'
                      : 'cursor-default'
                }`}
              >
                {isCheckedKing && (
                  <div
                    className="absolute inset-0 pointer-events-none"
                    style={{
                      background:
                        'radial-gradient(circle, rgba(239,68,68,0.85) 0%, rgba(220,38,38,0.45) 55%, rgba(220,38,38,0) 75%)',
                    }}
                  />
                )}

                {/* Rank coordinate on leftmost column */}
                {fIdx === 0 && (
                  <span
                    className={`absolute top-0.5 left-1 text-[10px] sm:text-xs font-bold leading-none pointer-events-none ${coordColor}`}
                  >
                    {rank}
                  </span>
                )}

                {/* File coordinate on bottom row */}
                {rIdx === 7 && (
                  <span
                    className={`absolute bottom-0.5 right-1 text-[10px] sm:text-xs font-bold leading-none pointer-events-none ${coordColor}`}
                  >
                    {file}
                  </span>
                )}

                {/* Legal move indicator */}
                {legalInfo && !legalInfo.isCapture && (
                  <div className="w-[28%] h-[28%] rounded-full bg-[#191715]/30 pointer-events-none z-10" />
                )}
                {legalInfo && legalInfo.isCapture && (
                  <div className="absolute inset-1 rounded-full border-[5px] sm:border-[6px] border-[#191715]/30 pointer-events-none z-10" />
                )}

                {/* Chess piece */}
                {piece && !isDraggingSource && (
                  <div className="w-[86%] h-[86%] z-20 transition-transform duration-75">
                    <ChessPiece piece={piece} />
                  </div>
                )}
              </div>
            );
          }),
        )}
      </div>

      {/* Floating dragged piece */}
      {dragState && dragState.moved && (
        <div
          className="fixed z-50 pointer-events-none -translate-x-1/2 -translate-y-1/2"
          style={{
            left: dragState.x,
            top: dragState.y,
            width: boardRef.current ? boardRef.current.clientWidth / 7.2 : 56,
            height: boardRef.current ? boardRef.current.clientWidth / 7.2 : 56,
          }}
        >
          <ChessPiece piece={dragState.piece} />
        </div>
      )}

      {/* Promotion Modal */}
      {pendingPromotion && (
        <div className="absolute inset-0 z-40 bg-[#0F0E0D]/80 backdrop-blur-xs flex items-center justify-center rounded-xl p-4">
          <div className="bg-[#191715] border border-[#D4A359]/35 rounded-2xl p-4 shadow-2xl max-w-xs w-full text-center">
            <h3 className="text-sm font-semibold text-[#F5F1EA] mb-3">Chọn quân phong cấp</h3>
            <div className="grid grid-cols-4 gap-2">
              {PROMOTION_LABELS.map(({ code, label }) => {
                const pieceCode = `${promoColorChar}${code.toUpperCase()}` as PieceCode;
                return (
                  <button
                    key={code}
                    type="button"
                    onClick={() => handlePromotionSelect(code)}
                    className="flex flex-col items-center gap-1 p-2 rounded-xl bg-[#24211E] hover:bg-[#D4A359]/20 border border-[#312D28] hover:border-[#D4A359] transition cursor-pointer"
                  >
                    <div className="w-11 h-11">
                      <ChessPiece piece={pieceCode} />
                    </div>
                    <span className="text-xs text-[#F5F1EA] font-medium">{label}</span>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => setPendingPromotion(null)}
              className="mt-3 text-xs text-[#B6AEA3] hover:text-[#F5F1EA] underline cursor-pointer"
            >
              Hủy
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
