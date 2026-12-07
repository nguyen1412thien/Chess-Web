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
  X,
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
  const [mobileDrawer, setMobileDrawer] = useState<'moves' | 'chat' | null>(null);
  const [unreadChatCount, setUnreadChatCount] = useState(0);

  const movesContainerRef = useRef<HTMLDivElement | null>(null);
  const prevLocalSideRef = useRef<Side>(localSide);
  const mobileDrawerRef = useRef(mobileDrawer);
  mobileDrawerRef.current = mobileDrawer;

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
        case 'rematch_updated':
        case 'countdown_finished': {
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
          if (incoming.senderSide !== prevLocalSideRef.current && mobileDrawerRef.current !== 'chat') {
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

  // Live clock tick during active play or countdown
  useEffect(() => {
    if (room.status !== 'playing' && room.status !== 'countdown') return;
    setNowMs(Date.now());
    const intervalMs = room.status === 'countdown' ? 100 : 250;
    const id = window.setInterval(() => setNowMs(Date.now()), intervalMs);
    return () => window.clearInterval(id);
  }, [room.status, room.turnStartedAtMs, room.countdownEndsAtMs]);

  // Auto-scroll moves list internally (never scroll outer page)
  useEffect(() => {
    const el = movesContainerRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [room.moves.length, mobileDrawer]);

  // Clear unread chat badge when opening chat drawer
  useEffect(() => {
    if (mobileDrawer === 'chat') {
      setUnreadChatCount(0);
    }
  }, [mobileDrawer]);

  // Close mobile drawer on Escape
  useEffect(() => {
    if (!mobileDrawer) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileDrawer(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileDrawer]);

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

  const countdownSeconds = useMemo(() => {
    if (room.status !== 'countdown' || !room.countdownEndsAtMs) return null;
    const remainingMs = room.countdownEndsAtMs - (nowMs + serverOffsetMs);
    if (remainingMs <= 0) return null;
    return Math.min(5, Math.ceil(remainingMs / 1000));
  }, [room.status, room.countdownEndsAtMs, nowMs, serverOffsetMs]);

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
            ? 'bg-white border-[#007AFF] shadow-[0_4px_16px_rgba(0,122,255,0.1)]'
            : 'bg-white border-slate-200'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className={`w-4 h-4 rounded-full border shrink-0 ${
              isWhite ? 'bg-white border-slate-400' : 'bg-slate-900 border-slate-900'
            }`}
          />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="font-semibold text-sm text-slate-900 truncate">
                {name ?? 'Đang chờ đối thủ...'}
              </span>
              {isLocal && (
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#007AFF]/10 text-[#007AFF] font-semibold shrink-0">
                  Bạn ({sideLabel(side)})
                </span>
              )}
            </div>
            {isActiveTurn && moveClock !== null && (
              <div className="text-[11px] text-[#007AFF] font-mono font-medium">
                Nước đi: {Math.ceil(moveClock)}s
              </div>
            )}
          </div>
        </div>

        <div
          className={`px-3 py-1 rounded-lg font-mono text-base sm:text-lg font-bold tracking-tight shrink-0 ${
            isActiveTurn
              ? isLowTime
                ? 'bg-red-50 text-red-600 border border-red-200'
                : 'bg-[#007AFF]/10 text-[#007AFF] border border-[#007AFF]/30'
              : 'bg-slate-100 text-slate-600 border border-slate-200'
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
          className="inline-flex items-center gap-1.5 text-xs px-2 sm:px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-medium"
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
          className="inline-flex items-center gap-1.5 text-xs px-2 sm:px-2.5 py-1 rounded-full bg-amber-50 text-amber-700 border border-amber-200 font-medium"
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
        className="inline-flex items-center gap-1.5 text-xs px-2 sm:px-2.5 py-1 rounded-full bg-red-50 text-red-700 border border-red-200 font-medium"
        title="Mất kết nối"
      >
        <WifiOff className="w-3.5 h-3.5" />
        <span className="hidden sm:inline">Mất kết nối</span>
      </span>
    );
  };

  const outcomeInfo = room.outcome ? formatOutcome(room.outcome, localSide) : null;

  return (
    <div className="min-h-[100dvh] lg:min-h-screen bg-[#F5F7FA] text-slate-900 flex flex-col">
      {/* Top Info Bar */}
      <header className="border-b border-slate-200 bg-white/90 backdrop-blur-md shrink-0 sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-2.5 sm:px-6 py-2 sm:py-2.5 flex items-center justify-between gap-1.5 sm:gap-2">
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
            <button
              type="button"
              onClick={() => copyToClipboard('code')}
              className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 hover:border-[#007AFF] rounded-lg px-2 sm:px-2.5 py-1 cursor-pointer transition"
              title="Nhấn để sao chép mã phòng"
            >
              <span className="hidden sm:inline text-xs text-slate-500">Phòng:</span>
              <span className="font-mono font-bold text-xs sm:text-sm tracking-widest text-[#007AFF]">
                {room.code}
              </span>
              {copiedType === 'code' ? (
                <Check className="w-3 h-3 text-emerald-600" />
              ) : (
                <Copy className="w-3 h-3 text-slate-400" />
              )}
            </button>

            <button
              type="button"
              onClick={() => copyToClipboard('link')}
              className="inline-flex items-center gap-1 text-xs px-2 sm:px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium transition cursor-pointer"
              title="Sao chép link mời"
            >
              {copiedType === 'link' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span className="hidden sm:inline">Đã chép link</span>
                </>
              ) : (
                <>
                  <Link2 className="w-3.5 h-3.5 text-[#007AFF]" />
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
              className="inline-flex items-center gap-1 text-xs px-2 sm:px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium transition cursor-pointer"
              title="Xoay bàn cờ"
            >
              <ArrowUpDown className="w-3.5 h-3.5 text-[#007AFF]" />
              <span className="hidden sm:inline">Xoay bàn</span>
            </button>

            <button
              type="button"
              onClick={onLeaveRoom}
              className="inline-flex items-center gap-1 text-xs px-2 sm:px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-red-50 text-slate-700 hover:text-red-600 border border-transparent hover:border-red-200 font-medium transition cursor-pointer"
              title="Rời phòng"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Rời phòng</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 min-h-0 max-w-6xl w-full mx-auto px-2.5 sm:px-6 py-2 sm:py-4 flex flex-col lg:grid lg:grid-cols-[minmax(0,560px)_1fr] gap-2.5 sm:gap-5 lg:items-start">
        {/* Left Column: Board + Player Bars (pinned on mobile) */}
        <div className="w-full max-w-[560px] mx-auto space-y-1.5 sm:space-y-2 shrink-0">
          {wsError && (
            <div className="bg-red-50 border border-red-200 text-red-700 text-xs sm:text-sm px-3.5 py-2 rounded-xl font-medium">
              {wsError}
            </div>
          )}

          {room.status === 'waiting' && (
            <div className="bg-[#007AFF]/8 border border-[#007AFF]/25 text-[#005BBF] text-xs sm:text-sm px-3.5 py-2.5 rounded-xl flex items-center justify-between gap-2">
              <span>
                Đang chờ đối thủ vào phòng <strong className="font-mono">{room.code}</strong>...
              </span>
              <span className="text-[11px] text-[#007AFF] font-medium shrink-0">Chess-iOS / Web</span>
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
              countdownSeconds={countdownSeconds}
              onMove={handleMove}
            />
          </div>

          {renderPlayerBar(bottomSide)}

          {/* Mobile Quick Action Bar: Biên bản & Chat Bottom Sheet triggers */}
          <div className="grid grid-cols-2 gap-2 pt-1 lg:hidden">
            <button
              type="button"
              onClick={() => setMobileDrawer((prev) => (prev === 'moves' ? null : 'moves'))}
              aria-expanded={mobileDrawer === 'moves'}
              className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                mobileDrawer === 'moves'
                  ? 'bg-[#007AFF] text-white border-[#007AFF] shadow-sm'
                  : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200'
              }`}
            >
              <ScrollText className="w-4 h-4" />
              <span>Biên bản ({room.moves.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setMobileDrawer((prev) => (prev === 'chat' ? null : 'chat'))}
              aria-expanded={mobileDrawer === 'chat'}
              className={`relative min-h-[44px] px-3 py-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
                mobileDrawer === 'chat'
                  ? 'bg-[#007AFF] text-white border-[#007AFF] shadow-sm'
                  : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200'
              }`}
            >
              <MessageSquare className="w-4 h-4" />
              <span>Chat ({room.chat.length})</span>
              {unreadChatCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-red-500 text-white text-[10px] font-bold leading-none">
                  {unreadChatCount}
                </span>
              )}
            </button>
          </div>

          {/* Game Controls & Finished Banner */}
          {room.status === 'playing' && (
            <div className="flex items-center justify-between pt-1">
              <div className="text-xs text-slate-500">
                Lượt đi:{' '}
                <strong className={room.turn === localSide ? 'text-[#007AFF]' : 'text-slate-800'}>
                  {sideLabel(room.turn)}
                  {room.turn === localSide ? ' (Lượt của bạn)' : ''}
                </strong>
                {room.inCheck && <span className="ml-2 text-red-600 font-semibold">• Chiếu!</span>}
              </div>

              <button
                type="button"
                onClick={() => setShowResignConfirm(true)}
                className="inline-flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg bg-white hover:bg-red-50 text-slate-600 hover:text-red-600 border border-slate-200 hover:border-red-200 font-medium transition cursor-pointer"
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
                  ? 'bg-blue-50 border-blue-200'
                  : outcomeInfo.tone === 'loss'
                    ? 'bg-red-50 border-red-200'
                    : 'bg-white border-slate-200'
              }`}
            >
              <div>
                <h3 className="text-base font-bold text-slate-900">{outcomeInfo.title}</h3>
                <p className="text-xs text-slate-600 mt-0.5">{outcomeInfo.reason}</p>
              </div>

              {room.supportsRematch && (
                <div className="pt-2 border-t border-slate-200">
                  {room.rematchOffer === null && (
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={swapSides}
                          onChange={(e) => setSwapSides(e.target.checked)}
                          className="rounded border-slate-300 bg-white accent-[#007AFF]"
                        />
                        <span>Đổi màu quân ván mới</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => handleRematchAction('offer')}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#007AFF] hover:bg-[#0062CC] text-white text-xs font-semibold transition cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Đấu lại</span>
                      </button>
                    </div>
                  )}

                  {room.rematchOffer && room.rematchOffer.fromSide === localSide && (
                    <div className="text-xs text-[#007AFF] font-medium flex items-center gap-2">
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>
                        Đã gửi lời mời đấu lại
                        {room.rematchOffer.swapSides ? ' (đổi màu quân)' : ''} — đang chờ đối thủ...
                      </span>
                    </div>
                  )}

                  {room.rematchOffer && room.rematchOffer.fromSide !== localSide && (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs text-slate-800 font-semibold">
                        Đối thủ mời đấu lại
                        {room.rematchOffer.swapSides ? ' (Đổi màu quân)' : ''}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleRematchAction('decline')}
                          className="px-3 py-1.5 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-700 text-xs font-medium transition cursor-pointer"
                        >
                          Từ chối
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRematchAction('accept')}
                          className="px-3 py-1.5 rounded-lg bg-[#007AFF] hover:bg-[#0062CC] text-white text-xs font-semibold transition cursor-pointer"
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

        {/* Mobile Bottom Sheet Backdrop */}
        {mobileDrawer !== null && (
          <div
            className="fixed inset-0 z-40 bg-slate-900/45 backdrop-blur-[1px] lg:hidden"
            onClick={() => setMobileDrawer(null)}
            aria-hidden="true"
          />
        )}

        {/* Right Column: Desktop Side Panel / Mobile Bottom Sheet Drawer */}
        <aside
          aria-label={mobileDrawer === 'chat' ? 'Chat trong phòng' : 'Biên bản nước đi'}
          className={`bg-white border border-slate-200/90 overflow-hidden flex-col lg:flex lg:w-full lg:max-w-none lg:h-[620px] lg:rounded-2xl lg:shadow-[0_4px_20px_rgba(15,23,42,0.04)] ${
            mobileDrawer !== null
              ? 'flex fixed inset-x-0 bottom-0 z-50 mx-auto w-full max-w-[560px] h-[75dvh] max-h-[75dvh] rounded-t-2xl shadow-[0_-12px_36px_rgba(15,23,42,0.22)] overscroll-contain lg:static lg:z-auto lg:max-h-none'
              : 'hidden'
          }`}
        >
          {/* Mobile Bottom Sheet Header (Handle + Tabs + Close) */}
          <div className="lg:hidden border-b border-slate-200 bg-slate-50 shrink-0">
            <div className="pt-2 pb-1 flex justify-center">
              <span className="w-10 h-1 rounded-full bg-slate-300" aria-hidden="true" />
            </div>
            <div className="flex items-center px-2">
              <div className="grid grid-cols-2 flex-1">
                <button
                  type="button"
                  onClick={() => setMobileDrawer('moves')}
                  className={`py-2.5 text-xs font-semibold flex items-center justify-center gap-1.5 border-b-2 transition cursor-pointer ${
                    mobileDrawer === 'moves'
                      ? 'border-[#007AFF] text-[#007AFF] bg-white rounded-t-lg'
                      : 'border-transparent text-slate-500'
                  }`}
                >
                  <ScrollText className="w-3.5 h-3.5" />
                  <span>Biên bản ({room.moves.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMobileDrawer('chat')}
                  className={`py-2.5 text-xs font-semibold flex items-center justify-center gap-1.5 border-b-2 transition cursor-pointer ${
                    mobileDrawer === 'chat'
                      ? 'border-[#007AFF] text-[#007AFF] bg-white rounded-t-lg'
                      : 'border-transparent text-slate-500'
                  }`}
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>Chat</span>
                  {unreadChatCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full bg-red-500 text-white text-[10px] font-bold leading-none">
                      {unreadChatCount}
                    </span>
                  )}
                </button>
              </div>
              <button
                type="button"
                onClick={() => setMobileDrawer(null)}
                aria-label="Đóng bảng"
                className="ml-1 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-200/70 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Desktop split: top Moves, bottom Chat */}
          <div
            className={`flex-col border-b border-slate-200 lg:h-[44%] min-h-0 ${
              mobileDrawer === 'moves' ? 'flex flex-1 lg:flex-none' : 'hidden lg:flex'
            }`}
          >
            <div className="hidden lg:flex items-center justify-between px-4 py-2.5 border-b border-slate-200 bg-slate-50">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                <ScrollText className="w-3.5 h-3.5 text-[#007AFF]" />
                <span>Biên bản nước đi</span>
              </div>
              <span className="text-[11px] text-slate-400">{room.moves.length} nước</span>
            </div>

            <div ref={movesContainerRef} className="flex-1 overflow-y-auto overscroll-contain px-3 py-2 bg-white pb-[max(0.75rem,env(safe-area-inset-bottom))] lg:pb-2">
              {movePairs.length === 0 ? (
                <div className="h-full flex items-center justify-center text-xs text-slate-400">
                  Chưa có nước đi nào.
                </div>
              ) : (
                <div className="space-y-1 text-sm font-mono">
                  {movePairs.map((pair) => (
                    <div
                      key={pair.num}
                      className="grid grid-cols-[40px_1fr_1fr] items-center px-2 py-1 rounded hover:bg-slate-50"
                    >
                      <span className="text-slate-400 text-xs">{pair.num}.</span>
                      <span className="text-slate-900 font-medium">{pair.white ?? ''}</span>
                      <span className="text-slate-600">{pair.black ?? ''}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div
            className={`flex-col flex-1 min-h-0 ${
              mobileDrawer === 'chat' ? 'flex' : 'hidden lg:flex'
            }`}
          >
            <div className="hidden lg:flex items-center gap-1.5 px-4 py-2.5 border-b border-slate-200 bg-slate-50">
              <MessageSquare className="w-3.5 h-3.5 text-[#007AFF]" />
              <span className="text-xs font-semibold text-slate-700">Chat trong phòng</span>
            </div>
            <div className="flex-1 min-h-0">
              <ChatPanel
                messages={room.chat}
                localSide={localSide}
                disabled={wsStatus === 'disconnected'}
                isVisible={mobileDrawer === 'chat'}
                onSendMessage={handleSendChat}
              />
            </div>
          </div>
        </aside>
      </main>

      {/* Resign Confirmation Modal */}
      {showResignConfirm && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-5 max-w-sm w-full shadow-2xl space-y-4">
            <h3 className="text-base font-bold text-slate-900">Xác nhận xin thua?</h3>
            <p className="text-sm text-slate-600">
              Bạn có chắc chắn muốn xin thua ván đấu này không? Đối thủ sẽ được tính thắng ngay lập
              tức.
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowResignConfirm(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={handleResign}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-semibold cursor-pointer"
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
