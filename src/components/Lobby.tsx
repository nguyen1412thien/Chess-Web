import React, { useEffect, useState } from 'react';
import { Clock, DoorOpen, Loader2, PlusCircle, Server, Timer, Users } from 'lucide-react';
import { ApiError, checkServerHealth, createRoom, joinRoom } from '../services/api';
import { loadPlayerName, savePlayerName } from '../services/storage';
import type { JoinOrCreateRoomResponse, Side } from '../types/chess';
import { GAME_TIME_OPTIONS, MOVE_TIMEOUT_OPTIONS } from '../utils/format';

interface LobbyProps {
  initialRoomCode?: string;
  onEnterRoom: (data: JoinOrCreateRoomResponse, playerName: string) => void;
}

type ServerStatus = 'checking' | 'ready' | 'waking';

export const Lobby: React.FC<LobbyProps> = ({ initialRoomCode = '', onEnterRoom }) => {
  const [playerName, setPlayerName] = useState(() => loadPlayerName());
  const [preferredSide, setPreferredSide] = useState<Side | 'random'>('white');
  const [gameTimeSeconds, setGameTimeSeconds] = useState<number>(600);
  const [moveTimeoutSeconds, setMoveTimeoutSeconds] = useState<number>(60);
  const [roomCode, setRoomCode] = useState(() => initialRoomCode.trim().toUpperCase());
  const [mobileMode, setMobileMode] = useState<'create' | 'join'>(() =>
    initialRoomCode.trim() ? 'join' : 'create',
  );

  const [serverStatus, setServerStatus] = useState<ServerStatus>('checking');
  const [submittingAction, setSubmittingAction] = useState<'create' | 'join' | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (initialRoomCode) {
      setRoomCode(initialRoomCode.trim().toUpperCase());
    }
  }, [initialRoomCode]);

  useEffect(() => {
    let cancelled = false;
    const wakeTimer = window.setTimeout(() => {
      if (!cancelled) {
        setServerStatus((prev) => (prev === 'checking' ? 'waking' : prev));
      }
    }, 2500);

    const pingHealth = async () => {
      const ok = await checkServerHealth(20000);
      if (cancelled) return;
      window.clearTimeout(wakeTimer);
      if (ok) {
        setServerStatus('ready');
      } else {
        setServerStatus('waking');
        // Retry once more in background
        const retryOk = await checkServerHealth(25000);
        if (!cancelled && retryOk) {
          setServerStatus('ready');
        }
      }
    };

    void pingHealth();

    return () => {
      cancelled = true;
      window.clearTimeout(wakeTimer);
    };
  }, []);

  const validateName = (): string | null => {
    const trimmed = playerName.trim();
    if (!trimmed) {
      setErrorMessage('Vui lòng nhập tên kỳ thủ trước khi tạo hoặc vào phòng.');
      return null;
    }
    if (trimmed.length > 32) {
      setErrorMessage('Tên kỳ thủ tối đa 32 ký tự.');
      return null;
    }
    savePlayerName(trimmed);
    return trimmed;
  };

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    const validName = validateName();
    if (!validName) return;

    setSubmittingAction('create');
    const resolvedSide: Side =
      preferredSide === 'random' ? (Math.random() < 0.5 ? 'white' : 'black') : preferredSide;
    try {
      const res = await createRoom(validName, gameTimeSeconds, moveTimeoutSeconds, resolvedSide);
      onEnterRoom(res, validName);
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage('Không thể tạo phòng. Vui lòng thử lại.');
      }
    } finally {
      setSubmittingAction(null);
    }
  };

  const handleJoinRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    const validName = validateName();
    if (!validName) return;

    const normalizedCode = roomCode.trim().toUpperCase();
    if (!/^[A-Z0-9]{6}$/.test(normalizedCode)) {
      setErrorMessage('Mã phòng phải gồm đúng 6 ký tự chữ hoặc số.');
      return;
    }

    setSubmittingAction('join');
    try {
      const res = await joinRoom(normalizedCode, validName);
      onEnterRoom(res, validName);
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage('Không thể vào phòng. Vui lòng kiểm tra mã phòng.');
      }
    } finally {
      setSubmittingAction(null);
    }
  };

  return (
    <div className="min-h-screen salon-bg flex flex-col items-center justify-start sm:justify-center px-3.5 sm:px-4 py-5 sm:py-8">
      <div className="w-full max-w-3xl space-y-4 sm:space-y-6">
        {/* Header */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#D4A359]/12 border border-[#D4A359]/30 text-[#D4A359] text-xs font-medium">
            <Users className="w-3.5 h-3.5" />
            <span>Chơi Cờ Vua Online PvP — Kết nối Chess-iOS &amp; Chess-Web</span>
          </div>
          <h1
            className="text-3xl sm:text-4xl font-bold tracking-tight text-[#F5F1EA]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Chess-Web Online
          </h1>
          <p className="text-sm text-[#B6AEA3]">
            Tạo phòng mới hoặc nhập mã phòng 6 ký tự để đấu trực tiếp cùng bạn bè.
          </p>
        </div>

        {/* Server status banner */}
        <div
          className={`flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl border text-xs sm:text-sm ${
            serverStatus === 'ready'
              ? 'bg-[#6BA583]/10 border-[#6BA583]/30 text-[#9AD0AF]'
              : 'bg-[#D4A359]/10 border-[#D4A359]/30 text-[#E6C58D]'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {serverStatus === 'ready' ? (
              <Server className="w-4 h-4 text-[#6BA583] shrink-0" />
            ) : (
              <Loader2 className="w-4 h-4 text-[#D4A359] animate-spin shrink-0" />
            )}
            <span>
              {serverStatus === 'ready'
                ? 'Máy chủ Chess-Server đã sẵn sàng.'
                : serverStatus === 'waking'
                  ? 'Máy chủ Render (free-tier) đang khởi động, có thể mất 15–30 giây...'
                  : 'Đang kiểm tra kết nối máy chủ Chess-Server...'}
            </span>
          </div>
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${
              serverStatus === 'ready' ? 'bg-[#6BA583]' : 'bg-[#D4A359] animate-pulse'
            }`}
          />
        </div>

        {/* Player Name Input */}
        <div className="bg-[#191715]/95 border border-[#312D28] rounded-2xl p-4 sm:p-5 shadow-[0_12px_32px_rgba(0,0,0,0.45)]">
          <label htmlFor="player-name" className="block text-sm font-medium text-[#F5F1EA] mb-2">
            Tên kỳ thủ của bạn
          </label>
          <input
            id="player-name"
            type="text"
            value={playerName}
            onChange={(e) => setPlayerName(e.target.value)}
            maxLength={32}
            placeholder="Ví dụ: Kỳ thủ A"
            className="w-full bg-[#0F0E0D] border border-[#312D28] rounded-xl px-4 py-2.5 text-base sm:text-sm text-[#F5F1EA] placeholder:text-[#7E766C] focus:outline-none focus:border-[#D4A359] transition"
          />
        </div>

        {errorMessage && (
          <div className="bg-[#D95F59]/12 border border-[#D95F59]/40 text-[#F4A6A2] px-4 py-3 rounded-xl text-sm">
            {errorMessage}
          </div>
        )}

        {/* Mobile Segmented Switcher */}
        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#191715] border border-[#312D28] md:hidden">
          <button
            type="button"
            onClick={() => setMobileMode('create')}
            className={`py-2.5 rounded-lg text-sm font-semibold transition cursor-pointer ${
              mobileMode === 'create'
                ? 'bg-[#D4A359] text-[#14110D] shadow'
                : 'text-[#B6AEA3] hover:text-[#F5F1EA]'
            }`}
          >
            Tạo phòng
          </button>
          <button
            type="button"
            onClick={() => setMobileMode('join')}
            className={`py-2.5 rounded-lg text-sm font-semibold transition cursor-pointer ${
              mobileMode === 'join'
                ? 'bg-[#D4A359] text-[#14110D] shadow'
                : 'text-[#B6AEA3] hover:text-[#F5F1EA]'
            }`}
          >
            Vào phòng
          </button>
        </div>

        {/* Create & Join Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
          {/* Create Room */}
          <form
            onSubmit={handleCreateRoom}
            className={`bg-[#191715]/95 border border-[#312D28] rounded-2xl p-4 sm:p-5 shadow-[0_12px_32px_rgba(0,0,0,0.45)] flex-col justify-between space-y-4 ${
              mobileMode === 'create' ? 'flex' : 'hidden md:flex'
            }`}
          >
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-[#F5F1EA] font-semibold text-lg">
                <PlusCircle className="w-5 h-5 text-[#D4A359]" />
                <h2>Tạo phòng mới</h2>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#B6AEA3] mb-2">
                  Chọn phe của bạn
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { value: 'white', label: 'Trắng' },
                      { value: 'black', label: 'Đen' },
                      { value: 'random', label: 'Ngẫu nhiên' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setPreferredSide(opt.value)}
                      className={`px-2.5 py-2 rounded-lg text-xs font-medium border transition cursor-pointer flex items-center justify-center gap-1.5 ${
                        preferredSide === opt.value
                          ? 'bg-[#D4A359]/18 border-[#D4A359] text-[#F2D199]'
                          : 'bg-[#0F0E0D] border-[#312D28] text-[#B6AEA3] hover:border-[#524B43]'
                      }`}
                    >
                      {opt.value !== 'random' && (
                        <span
                          className={`w-2.5 h-2.5 rounded-full border ${
                            opt.value === 'white'
                              ? 'bg-[#F5F1EA] border-[#B6AEA3]'
                              : 'bg-[#191715] border-[#7E766C]'
                          }`}
                        />
                      )}
                      <span>{opt.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="flex items-center gap-1.5 text-xs font-medium text-[#B6AEA3] mb-2">
                  <Clock className="w-3.5 h-3.5 text-[#D4A359]" />
                  <span>Tổng thời gian mỗi bên</span>
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {GAME_TIME_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setGameTimeSeconds(opt.value)}
                      className={`px-2.5 py-2 rounded-lg text-xs font-medium border transition cursor-pointer ${
                        gameTimeSeconds === opt.value
                          ? 'bg-[#D4A359]/18 border-[#D4A359] text-[#F2D199]'
                          : 'bg-[#0F0E0D] border-[#312D28] text-[#B6AEA3] hover:border-[#524B43]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="flex items-center gap-1.5 text-xs font-medium text-[#B6AEA3] mb-2">
                  <Timer className="w-3.5 h-3.5 text-[#D4A359]" />
                  <span>Thời gian mỗi nước</span>
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {MOVE_TIMEOUT_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setMoveTimeoutSeconds(opt.value)}
                      className={`px-2.5 py-2 rounded-lg text-xs font-medium border transition cursor-pointer ${
                        moveTimeoutSeconds === opt.value
                          ? 'bg-[#D4A359]/18 border-[#D4A359] text-[#F2D199]'
                          : 'bg-[#0F0E0D] border-[#312D28] text-[#B6AEA3] hover:border-[#524B43]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={submittingAction !== null}
              className="w-full py-3 rounded-xl bg-[#D4A359] hover:bg-[#E2B56E] disabled:bg-[#24211E] disabled:text-[#7E766C] text-[#14110D] font-semibold text-sm flex items-center justify-center gap-2 transition cursor-pointer disabled:cursor-not-allowed shadow-lg shadow-[#D4A359]/10"
            >
              {submittingAction === 'create' ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Đang tạo phòng...</span>
                </>
              ) : (
                <>
                  <PlusCircle className="w-4 h-4" />
                  <span>Tạo phòng mới</span>
                </>
              )}
            </button>
          </form>

          {/* Join Room */}
          <form
            onSubmit={handleJoinRoom}
            className={`bg-[#191715]/95 border border-[#312D28] rounded-2xl p-4 sm:p-5 shadow-[0_12px_32px_rgba(0,0,0,0.45)] flex-col justify-between space-y-4 ${
              mobileMode === 'join' ? 'flex' : 'hidden md:flex'
            }`}
          >
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-[#F5F1EA] font-semibold text-lg">
                <DoorOpen className="w-5 h-5 text-[#D4A359]" />
                <h2>Vào phòng bằng mã</h2>
              </div>

              <div>
                <label htmlFor="room-code" className="block text-xs font-medium text-[#B6AEA3] mb-2">
                  Mã phòng (6 ký tự)
                </label>
                <input
                  id="room-code"
                  type="text"
                  value={roomCode}
                  onChange={(e) => setRoomCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))}
                  maxLength={6}
                  placeholder="ABCDEF"
                  className="w-full bg-[#0F0E0D] border border-[#312D28] rounded-xl px-4 py-3 text-center text-2xl font-mono font-bold tracking-[0.35em] text-[#D4A359] placeholder:text-[#4A433C] placeholder:tracking-[0.2em] focus:outline-none focus:border-[#D4A359] transition uppercase"
                />
              </div>

              <p className="text-xs text-[#B6AEA3] leading-relaxed">
                Nhập mã phòng từ người tạo trên <strong className="text-[#F5F1EA]">Chess-iOS</strong>{' '}
                hoặc <strong className="text-[#F5F1EA]">Chess-Web</strong>. Bạn sẽ tự động vào bên{' '}
                <strong className="text-[#F5F1EA]">phe còn lại</strong> của phòng.
              </p>
            </div>

            <button
              type="submit"
              disabled={submittingAction !== null}
              className="w-full py-3 rounded-xl bg-[#24211E] hover:bg-[#312D28] border border-[#D4A359]/50 hover:border-[#D4A359] disabled:opacity-50 text-[#F5F1EA] font-semibold text-sm flex items-center justify-center gap-2 transition cursor-pointer disabled:cursor-not-allowed"
            >
              {submittingAction === 'join' ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-[#D4A359]" />
                  <span>Đang vào phòng...</span>
                </>
              ) : (
                <>
                  <DoorOpen className="w-4 h-4 text-[#D4A359]" />
                  <span>Vào phòng</span>
                </>
              )}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
