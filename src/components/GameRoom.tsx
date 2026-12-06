import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpDown,
  Check,
  Copy,
  Flag,
  Link2,
  LogOut,
  MessageSquare,
  RefreshCw,
  ScrollText,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useChessSocket } from '../hooks/useChessSocket';
import { postChat, postMove, postRematch, postResign } from '../services/api';
import type {
  ChatMessage,
  RoomState,
  ServerWsMessage,
  Side,
  WsConnectionStatus,
} from '../types/chess';
import { formatOutcome, formatSeconds, sideLabel } from '../utils/format';
import { ChatPanel } from './ChatPanel';
import { ChessBoard } from './ChessBoard';

interface GameRoomProps {
  initialRoom: RoomState;
  playerToken: string;
  initialLocalSide: Side;
  onRoomSync: (room: RoomState, localSide: Side) => void;
  onLeaveRoom: () => void;
}

export const GameRoom: React.FC<GameRoomProps> = ({
  initialRoom,
  playerToken,
  initialLocalSide,
  onRoomSync,
  onLeaveRoom,
}) => {
  const [room, setRoom] = useState<RoomState>(initialRoom);
  const [localSide, setLocalSide] = useState<Side>(initialRoom.localSide ?? initialLocalSide);
  const [boardOrientation, setBoardOrientation] = useState<Side>(
    initialRoom.localSide ?? initialLocalSide,
  );
  const [serverOffsetMs, setServerOffsetMs] = useState<number>(
    () => initialRoom.serverTimeMs - Date.now(),
  );
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [wsError, setWsError] = useState<string | null>(null);
  const [copiedType, setCopiedType] = useState<'code' | 'link' | null>(null);
  const [showResignConfirm, setShowResignConfirm] = useState(false);
  const [swapSides, setSwapSides] = useState(true);
  const [mobileTab, setMobileTab] = useState<'moves' | 'chat'>('moves');
  const [unreadChatCount, setUnreadChatCount] = useState(0);

  const movesEndRef = useRef<HTMLDivElement | null>(null);
  const prevLocalSideRef = useRef<Side>(localSide);
  const mobileTabRef = useRef(mobileTab);
  mobileTabRef.current = mobileTab;

  const applyRoomSnapshot = useCallback(
    (nextRoom: RoomState) => {
      setRoom(nextRoom);
      setServerOffsetMs(nextRoom.serverTimeMs - Date.now());
      const resolvedSide = nextRoom.localSide ?? prevLocalSideRef.current;
      if (resolvedSide !== prevLocalSideRef.current) {
        prevLocalSideRef.current = resolvedSide;
        setLocalSide(resolvedSide);
        setBoardOrientation(resolvedSide);
      }
      onRoomSync(nextRoom, resolvedSide);
    },
    [onRoomSync],
  );

  const handleWsMessage = useCallback(
    (msg: ServerWsMessage) => {
      switch (msg.type) {
        case 'room_state':
        case 'player_joined':
        case 'move_made':
        case 'game_over':
        case 'rematch_updated': {
          setWsError(null);
          applyRoomSnapshot(msg.room);
          break;
        }
        case 'chat_message': {
          const incoming: ChatMessage = msg.message;
          setRoom((prev) => {
            if (prev.chat.some((c) => c.id === incoming.id)) {
              return prev;
            }
            return { ...prev, chat: [...prev.chat, incoming] };
          });
          if (incoming.senderSide !== prevLocalSideRef.current && mobileTabRef.current !== 'chat') {
            setUnreadChatCount((c) => c + 1);
          }
          break;
        }
        case 'pong': {
          setServerOffsetMs(msg.serverTimeMs - Date.now());
          break;
        }
        case 'error': {
          setWsError(msg.message);
          break;
        }
      }
    },
    [applyRoomSnapshot],
  );

  const { status: wsStatus, send } = useChessSocket({
    code: room.code,
    playerToken,
    onMessage: handleWsMessage,
  });

  // Live clock tick during active play
  useEffect(() => {
    if (room.status !== 'playing') return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [room.status, room.turnStartedAtMs]);

  // Auto-scroll moves list
  useEffect(() => {
    movesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [room.moves.length]);

  // Clear unread chat badge when switching to chat tab
  useEffect(() => {
    if (mobileTab === 'chat') {
      setUnreadChatCount(0);
    }
  }, [mobileTab]);

  // Auto-dismiss transient error after 4s
  useEffect(() => {
    if (!wsError) return;
    const t = window.setTimeout(() => setWsError(null), 4000);
    return () => window.clearTimeout(t);
  }, [wsError]);

  const { whiteClock, blackClock, moveClock } = useMemo(() => {
    let w = room.whiteRemainingSeconds;
    let b = room.blackRemainingSeconds;
    let m = room.moveRemainingSeconds;

    if (room.status === 'playing' && room.turnStartedAtMs !== null) {
      const elapsedSec = Math.max(0, (nowMs + serverOffsetMs - room.turnStartedAtMs) / 1000);
      if (room.turn === 'white' && w !== null) {
        w = Math.max(0, w - elapsedSec);
      } else if (room.turn === 'black' && b !== null) {
        b = Math.max(0, b - elapsedSec);
      }
      if (m !== null) {
        m = Math.max(0, m - elapsedSec);
      }
    }

    return { whiteClock: w, blackClock: b, moveClock: m };
  }, [
    room.whiteRemainingSeconds,
    room.blackRemainingSeconds,
    room.moveRemainingSeconds,
    room.status,
    room.turn,
    room.turnStartedAtMs,
    nowMs,
    serverOffsetMs,
  ]);

  const lastMove = useMemo(() => {
    const last = room.moves[room.moves.length - 1];
    if (!last || last.uci.length < 4) return null;
    return {
      from: last.uci.slice(0, 2),
      to: last.uci.slice(2, 4),
    };
  }, [room.moves]);

  const movePairs = useMemo(() => {
    const pairs: Array<{ num: number; white?: string; black?: string }> = [];
    for (let i = 0; i < room.moves.length; i += 2) {
      pairs.push({
        num: Math.floor(i / 2) + 1,
        white: room.moves[i]?.san,
        black: room.moves[i + 1]?.san,
      });
    }
    return pairs;
  }, [room.moves]);

  const canMove = room.status === 'playing' && room.turn === localSide;

  const handleMove = async (uci: string) => {
    setWsError(null);
    const sent = send({ type: 'move', uci });
    if (!sent) {
      try {
        const updated = await postMove(room.code, playerToken, uci);
        applyRoomSnapshot(updated);
      } catch (err) {
        setWsError(err instanceof Error ? err.message : 'Không thể gửi nước đi.');
      }
    }
  };

  const handleResign = async () => {
    setShowResignConfirm(false);
    const sent = send({ type: 'resign' });
    if (!sent) {
      try {
        const updated = await postResign(room.code, playerToken);
        applyRoomSnapshot(updated);
      } catch (err) {
        setWsError(err instanceof Error ? err.message : 'Không thể xin thua.');
      }
    }
  };

  const handleRematchAction = async (action: 'offer' | 'accept' | 'decline') => {
    const payload =
      action === 'offer'
        ? { type: 'rematch' as const, action, swapSides }
        : { type: 'rematch' as const, action };
    const sent = send(payload);
    if (!sent) {
      try {
        const updated = await postRematch(
          room.code,
          playerToken,
          action,
          action === 'offer' ? swapSides : undefined,
        );
        applyRoomSnapshot(updated);
      } catch (err) {
        setWsError(err instanceof Error ? err.message : 'Không thể thực hiện đấu lại.');
      }
    }
  };

  const handleSendChat = async (text: string) => {
    const sent = send({ type: 'chat', text });
    if (!sent) {
      try {
        await postChat(room.code, playerToken, text);
      } catch (err) {
        setWsError(err instanceof Error ? err.message : 'Không thể gửi tin nhắn.');
      }
    }
  };

  const copyToClipboard = async (type: 'code' | 'link') => {
    const value =
      type === 'code' ? room.code : `${window.location.origin}/?room=${encodeURIComponent(room.code)}`;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedType(type);
      window.setTimeout(() => setCopiedType(null), 1800);
    } catch {
      setWsError('Trình duyệt không cho phép sao chép tự động.');
    }
  };

  const topSide: Side = boardOrientation === 'white' ? 'black' : 'white';
  const bottomSide: Side = boardOrientation;

  const renderPlayerBar = (side: Side) => {
    const isWhite = side === 'white';
    const name = isWhite ? room.whiteName : room.blackName;
    const isLocal = side === localSide;
    const isActiveTurn = room.status === 'playing' && room.turn === side;
    const clockSeconds = isWhite ? whiteClock : blackClock;
    const isLowTime = clockSeconds !== null && clockSeconds <= 20;

    return (
      <div
        className={`flex items-center justify-between gap-2.5 px-3 py-2 sm:px-3.5 sm:py-2.5 rounded-xl border transition ${
          isActiveTurn
            ? 'bg-[#24211E] border-[#D4A359]/65 shadow-[0_6px_20px_rgba(212,163,89,0.12)]'
            : 'bg-[#191715]/95 border-[#312D28]'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className={`w-4 h-4 rounded-full border shrink-0 ${
              isWhite ? 'bg-[#F5F1EA] border-[#B6AEA3]' : 'bg-[#141210] border-[#7E766C]'
            }`}
          />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="font-semibold text-sm text-[#F5F1EA] truncate">
                {name ?? 'Đang chờ đối thủ...'}
              </span>
              {isLocal && (
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#D4A359]/18 text-[#F2D199] border border-[#D4A359]/30 font-medium shrink-0">
                  Bạn ({sideLabel(side)})
                </span>
              )}
            </div>
            {isActiveTurn && moveClock !== null && (
              <div className="text-[11px] text-[#D4A359] font-mono">
                Nước đi: {Math.ceil(moveClock)}s
              </div>
            )}
          </div>
        </div>

        <div
          className={`px-3 py-1 rounded-lg font-mono text-base sm:text-lg font-bold tracking-tight shrink-0 ${
            isActiveTurn
              ? isLowTime
                ? 'bg-[#D95F59]/20 text-[#F4A6A2] border border-[#D95F59]/50'
                : 'bg-[#D4A359]/20 text-[#F2D199] border border-[#D4A359]/45'
              : 'bg-[#0F0E0D] text-[#B6AEA3] border border-[#312D28]'
          }`}
        >
          {formatSeconds(clockSeconds)}
        </div>
      </div>
    );
  };

  const renderWsBadge = (status: WsConnectionStatus) => {
    if (status === 'connected') {
      return (
        <span
          className="inline-flex items-center gap-1.5 text-xs px-2 sm:px-2.5 py-1 rounded-full bg-[#6BA583]/15 text-[#9AD0AF] border border-[#6BA583]/30"
          title="Đã kết nối"
        >
          <Wifi className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Đã kết nối</span>
        </span>
      );
    }
    if (status === 'connecting' || status === 'reconnecting') {
      return (
        <span
          className="inline-flex items-center gap-1.5 text-xs px-2 sm:px-2.5 py-1 rounded-full bg-[#D4A359]/15 text-[#F2D199] border border-[#D4A359]/30"
          title={status === 'reconnecting' ? 'Đang kết nối lại...' : 'Đang kết nối...'}
        >
          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
          <span className="hidden sm:inline">
            {status === 'reconnecting' ? 'Đang kết nối lại...' : 'Đang kết nối...'}
          </span>
        </span>
      );
    }
    return (
      <span
        className="inline-flex items-center gap-1.5 text-xs px-2 sm:px-2.5 py-1 rounded-full bg-[#D95F59]/15 text-[#F4A6A2] border border-[#D95F59]/30"
        title="Mất kết nối"
      >
        <WifiOff className="w-3.5 h-3.5" />
        <span className="hidden sm:inline">Mất kết nối</span>
      </span>
    );
  };

  const outcomeInfo = room.outcome ? formatOutcome(room.outcome, localSide) : null;

  return (
    <div className="min-h-screen salon-bg text-[#F5F1EA] flex flex-col">
      {/* Top Info Bar */}
      <header className="border-b border-[#312D28] bg-[#141210]/90 backdrop-blur-md sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-2.5 sm:px-6 py-2 sm:py-2.5 flex items-center justify-between gap-1.5 sm:gap-2">
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
            <button
              type="button"
              onClick={() => copyToClipboard('code')}
              className="flex items-center gap-1.5 bg-[#0F0E0D] border border-[#312D28] hover:border-[#D4A359]/60 rounded-lg px-2 sm:px-2.5 py-1 cursor-pointer transition"
              title="Nhấn để sao chép mã phòng"
            >
              <span className="hidden sm:inline text-xs text-[#B6AEA3]">Phòng:</span>
              <span className="font-mono font-bold text-xs sm:text-sm tracking-widest text-[#D4A359]">
                {room.code}
              </span>
              {copiedType === 'code' ? (
                <Check className="w-3 h-3 text-[#6BA583]" />
              ) : (
                <Copy className="w-3 h-3 text-[#B6AEA3]" />
              )}
            </button>

            <button
              type="button"
              onClick={() => copyToClipboard('link')}
              className="inline-flex items-center gap-1 text-xs px-2 sm:px-2.5 py-1.5 rounded-lg bg-[#24211E] hover:bg-[#312D28] text-[#F5F1EA] transition cursor-pointer"
              title="Sao chép link mời"
            >
              {copiedType === 'link' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#6BA583]" />
                  <span className="hidden sm:inline">Đã chép link</span>
                </>
              ) : (
                <>
                  <Link2 className="w-3.5 h-3.5 text-[#D4A359]" />
                  <span className="hidden sm:inline">Copy link mời</span>
                  <span className="sm:hidden">Link</span>
                </>
              )}
            </button>

            {renderWsBadge(wsStatus)}
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setBoardOrientation((o) => (o === 'white' ? 'black' : 'white'))}
              className="inline-flex items-center gap-1 text-xs px-2 sm:px-2.5 py-1.5 rounded-lg bg-[#24211E] hover:bg-[#312D28] text-[#F5F1EA] transition cursor-pointer"
              title="Xoay bàn cờ"
            >
              <ArrowUpDown className="w-3.5 h-3.5 text-[#D4A359]" />
              <span className="hidden sm:inline">Xoay bàn</span>
            </button>

            <button
              type="button"
              onClick={onLeaveRoom}
              className="inline-flex items-center gap-1 text-xs px-2 sm:px-2.5 py-1.5 rounded-lg bg-[#24211E] hover:bg-[#D95F59]/20 text-[#F5F1EA] hover:text-[#F4A6A2] border border-transparent hover:border-[#D95F59]/40 transition cursor-pointer"
              title="Rời phòng"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Rời phòng</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-2.5 sm:px-6 py-2.5 sm:py-4 grid grid-cols-1 lg:grid-cols-[minmax(0,560px)_1fr] gap-3 sm:gap-5 items-start">
        {/* Left Column: Board + Player Bars */}
        <div className="w-full max-w-[560px] mx-auto space-y-2">
          {wsError && (
            <div className="bg-[#D95F59]/15 border border-[#D95F59]/45 text-[#F4A6A2] text-xs sm:text-sm px-3.5 py-2 rounded-xl">
              {wsError}
            </div>
          )}

          {room.status === 'waiting' && (
            <div className="bg-[#D4A359]/12 border border-[#D4A359]/35 text-[#F2D199] text-xs sm:text-sm px-3.5 py-2.5 rounded-xl flex items-center justify-between gap-2">
              <span>
                Đang chờ đối thủ vào phòng <strong className="font-mono">{room.code}</strong>...
              </span>
              <span className="text-[11px] text-[#D4A359] shrink-0">Chess-iOS / Web</span>
            </div>
          )}

          {renderPlayerBar(topSide)}

          <div className="relative">
            <ChessBoard
              fen={room.fen}
              orientation={boardOrientation}
              localSide={localSide}
              canMove={canMove}
              inCheck={room.inCheck}
              lastMove={lastMove}
              onMove={handleMove}
            />
          </div>

          {renderPlayerBar(bottomSide)}

          {/* Game Controls & Finished Banner */}
          {room.status === 'playing' && (
            <div className="flex items-center justify-between pt-1">
              <div className="text-xs text-[#B6AEA3]">
                Lượt đi:{' '}
                <strong className={room.turn === localSide ? 'text-[#D4A359]' : 'text-[#F5F1EA]'}>
                  {sideLabel(room.turn)}
                  {room.turn === localSide ? ' (Lượt của bạn)' : ''}
                </strong>
                {room.inCheck && <span className="ml-2 text-[#D95F59] font-semibold">• Chiếu!</span>}
              </div>

              <button
                type="button"
                onClick={() => setShowResignConfirm(true)}
                className="inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg bg-[#191715] hover:bg-[#D95F59]/15 text-[#B6AEA3] hover:text-[#F4A6A2] border border-[#312D28] hover:border-[#D95F59]/45 transition cursor-pointer"
              >
                <Flag className="w-3.5 h-3.5" />
                <span>Xin thua</span>
              </button>
            </div>
          )}

          {room.status === 'finished' && outcomeInfo && (
            <div
              className={`rounded-2xl p-4 border space-y-3 ${
                outcomeInfo.tone === 'win'
                  ? 'bg-[#6BA583]/12 border-[#6BA583]/40'
                  : outcomeInfo.tone === 'loss'
                    ? 'bg-[#D95F59]/12 border-[#D95F59]/40'
                    : 'bg-[#191715] border-[#312D28]'
              }`}
            >
              <div>
                <h3 className="text-base font-bold text-[#F5F1EA]">{outcomeInfo.title}</h3>
                <p className="text-xs text-[#B6AEA3] mt-0.5">{outcomeInfo.reason}</p>
              </div>

              {room.supportsRematch && (
                <div className="pt-2 border-t border-[#312D28]">
                  {room.rematchOffer === null && (
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <label className="inline-flex items-center gap-2 text-xs text-[#B6AEA3] cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={swapSides}
                          onChange={(e) => setSwapSides(e.target.checked)}
                          className="rounded border-[#312D28] bg-[#0F0E0D] accent-[#D4A359]"
                        />
                        <span>Đổi màu quân ván mới</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => handleRematchAction('offer')}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#D4A359] hover:bg-[#E2B56E] text-[#14110D] text-xs font-semibold transition cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Đấu lại</span>
                      </button>
                    </div>
                  )}

                  {room.rematchOffer && room.rematchOffer.fromSide === localSide && (
                    <div className="text-xs text-[#F2D199] flex items-center gap-2">
                      <RefreshCw className="w-3.5 h-3.5 animate-spin text-[#D4A359]" />
                      <span>
                        Đã gửi lời mời đấu lại
                        {room.rematchOffer.swapSides ? ' (đổi màu quân)' : ''} — đang chờ đối thủ...
                      </span>
                    </div>
                  )}

                  {room.rematchOffer && room.rematchOffer.fromSide !== localSide && (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs text-[#F5F1EA] font-medium">
                        Đối thủ mời đấu lại
                        {room.rematchOffer.swapSides ? ' (Đổi màu quân)' : ''}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleRematchAction('decline')}
                          className="px-3 py-1.5 rounded-lg bg-[#24211E] hover:bg-[#312D28] text-[#F5F1EA] text-xs font-medium transition cursor-pointer"
                        >
                          Từ chối
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRematchAction('accept')}
                          className="px-3 py-1.5 rounded-lg bg-[#D4A359] hover:bg-[#E2B56E] text-[#14110D] text-xs font-semibold transition cursor-pointer"
                        >
                          Chấp nhận
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right Column: Moves + Chat */}
        <div className="bg-[#191715]/95 border border-[#312D28] rounded-2xl overflow-hidden shadow-[0_12px_32px_rgba(0,0,0,0.45)] flex flex-col h-[310px] sm:h-[380px] lg:h-[620px]">
          {/* Mobile Tab Switcher */}
          <div className="grid grid-cols-2 border-b border-[#312D28] lg:hidden">
            <button
              type="button"
              onClick={() => setMobileTab('moves')}
              className={`py-2.5 text-xs font-semibold flex items-center justify-center gap-1.5 border-b-2 transition cursor-pointer ${
                mobileTab === 'moves'
                  ? 'border-[#D4A359] text-[#D4A359] bg-[#24211E]/50'
                  : 'border-transparent text-[#B6AEA3]'
              }`}
            >
              <ScrollText className="w-3.5 h-3.5" />
              <span>Nước đi ({room.moves.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setMobileTab('chat')}
              className={`py-2.5 text-xs font-semibold flex items-center justify-center gap-1.5 border-b-2 transition cursor-pointer ${
                mobileTab === 'chat'
                  ? 'border-[#D4A359] text-[#D4A359] bg-[#24211E]/50'
                  : 'border-transparent text-[#B6AEA3]'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Chat</span>
              {unreadChatCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-[#D4A359] text-[#14110D] text-[10px] font-bold">
                  {unreadChatCount}
                </span>
              )}
            </button>
          </div>

          {/* Desktop split: top Moves, bottom Chat */}
          <div
            className={`flex-col border-b border-[#312D28] lg:h-[44%] ${
              mobileTab === 'moves' ? 'flex flex-1 lg:flex-none' : 'hidden lg:flex'
            }`}
          >
            <div className="hidden lg:flex items-center justify-between px-4 py-2.5 border-b border-[#312D28] bg-[#141210]">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#F5F1EA]">
                <ScrollText className="w-3.5 h-3.5 text-[#D4A359]" />
                <span>Lịch sử nước đi</span>
              </div>
              <span className="text-[11px] text-[#7E766C]">{room.moves.length} nước</span>
            </div>

            <div className="flex-1 overflow-y-auto px-3 py-2">
              {movePairs.length === 0 ? (
                <div className="h-full flex items-center justify-center text-xs text-[#7E766C]">
                  Chưa có nước đi nào.
                </div>
              ) : (
                <div className="space-y-1 text-sm font-mono">
                  {movePairs.map((pair) => (
                    <div
                      key={pair.num}
                      className="grid grid-cols-[40px_1fr_1fr] items-center px-2 py-1 rounded hover:bg-[#24211E]"
                    >
                      <span className="text-[#7E766C] text-xs">{pair.num}.</span>
                      <span className="text-[#F5F1EA]">{pair.white ?? ''}</span>
                      <span className="text-[#B6AEA3]">{pair.black ?? ''}</span>
                    </div>
                  ))}
                  <div ref={movesEndRef} />
                </div>
              )}
            </div>
          </div>

          <div
            className={`flex-col flex-1 min-h-0 ${
              mobileTab === 'chat' ? 'flex' : 'hidden lg:flex'
            }`}
          >
            <div className="hidden lg:flex items-center gap-1.5 px-4 py-2.5 border-b border-[#312D28] bg-[#141210]">
              <MessageSquare className="w-3.5 h-3.5 text-[#D4A359]" />
              <span className="text-xs font-semibold text-[#F5F1EA]">Chat trong phòng</span>
            </div>
            <div className="flex-1 min-h-0">
              <ChatPanel
                messages={room.chat}
                localSide={localSide}
                disabled={wsStatus === 'disconnected'}
                onSendMessage={handleSendChat}
              />
            </div>
          </div>
        </div>
      </main>

      {/* Resign Confirmation Modal */}
      {showResignConfirm && (
        <div className="fixed inset-0 z-50 bg-[#0F0E0D]/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-[#191715] border border-[#312D28] rounded-2xl p-5 max-w-sm w-full shadow-2xl space-y-4">
            <h3 className="text-base font-bold text-[#F5F1EA]">Xác nhận xin thua?</h3>
            <p className="text-sm text-[#B6AEA3]">
              Bạn có chắc chắn muốn xin thua ván đấu này không? Đối thủ sẽ được tính thắng ngay lập
              tức.
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowResignConfirm(false)}
                className="px-4 py-2 rounded-xl bg-[#24211E] hover:bg-[#312D28] text-[#F5F1EA] text-xs font-medium cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={handleResign}
                className="px-4 py-2 rounded-xl bg-[#D95F59] hover:bg-[#E2736D] text-white text-xs font-semibold cursor-pointer"
              >
                Đồng ý xin thua
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
