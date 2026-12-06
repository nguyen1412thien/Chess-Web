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
    <div className="min-h-screen bg-[#F5F7FA] flex flex-col items-center justify-start sm:justify-center px-3.5 sm:px-4 py-5 sm:py-8">
      <div className="w-full max-w-3xl space-y-4 sm:space-y-6">
        {/* Header */}
        <div className="text-center space-y-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#007AFF]/10 border border-[#007AFF]/20 text-[#007AFF] text-xs font-semibold">
            <Users className="w-3.5 h-3.5" />
            <span>Chơi Cờ Vua Online PvP — Kết nối Chess-iOS &amp; Chess-Web</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900">
            Chess-Web Online
          </h1>
          <p className="text-sm text-slate-500">
            Tạo phòng mới hoặc nhập mã phòng 6 ký tự để đấu trực tiếp cùng bạn bè.
          </p>
        </div>

        {/* Server status banner */}
        <div
          className={`flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl border text-xs sm:text-sm ${
            serverStatus === 'ready'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
              : 'bg-amber-50 border-amber-200 text-amber-700'
          }`}
        >
          <div className="flex items-center gap-2.5">
            {serverStatus === 'ready' ? (
              <Server className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <Loader2 className="w-4 h-4 text-amber-600 animate-spin shrink-0" />
            )}
            <span className="font-medium">
              {serverStatus === 'ready'
                ? 'Máy chủ Chess-Server đã sẵn sàng.'
                : serverStatus === 'waking'
                  ? 'Máy chủ Render (free-tier) đang khởi động, có thể mất 15–30 giây...'
                  : 'Đang kiểm tra kết nối máy chủ Chess-Server...'}
            </span>
          </div>
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${
              serverStatus === 'ready' ? 'bg-emerald-500' : 'bg-amber-500 animate-pulse'
            }`}
          />
        </div>

        {/* Player Name Input */}
        <div className="bg-white border border-slate-200/90 rounded-2xl p-4 sm:p-5 shadow-[0_4px_20px_rgba(15,23,42,0.04)]">
          <label htmlFor="player-name" className="block text-sm font-semibold text-slate-800 mb-2">
            Tên kỳ thủ của bạn
          </label>
          <input
            id="player-name"
            type="text"
            value={playerName}
            onChange={(e) => setPlayerName(e.target.value)}
            maxLength={32}
            placeholder="Ví dụ: Kỳ thủ A"
            className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-base sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#007AFF] transition"
          />
        </div>

        {errorMessage && (
          <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm font-medium">
            {errorMessage}
          </div>
        )}

        {/* Mobile Segmented Switcher */}
        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-200/75 md:hidden">
          <button
            type="button"
            onClick={() => setMobileMode('create')}
            className={`py-2.5 rounded-lg text-sm font-semibold transition cursor-pointer ${
              mobileMode === 'create'
                ? 'bg-white text-[#007AFF] shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Tạo phòng
          </button>
          <button
            type="button"
            onClick={() => setMobileMode('join')}
            className={`py-2.5 rounded-lg text-sm font-semibold transition cursor-pointer ${
              mobileMode === 'join'
                ? 'bg-white text-[#007AFF] shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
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
            className={`bg-white border border-slate-200/90 rounded-2xl p-4 sm:p-5 shadow-[0_4px_20px_rgba(15,23,42,0.04)] flex-col justify-between space-y-4 ${
              mobileMode === 'create' ? 'flex' : 'hidden md:flex'
            }`}
          >
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-slate-900 font-bold text-lg">
                <PlusCircle className="w-5 h-5 text-[#007AFF]" />
                <h2>Tạo phòng mới</h2>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-500 mb-2">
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
                      className={`px-2.5 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer flex items-center justify-center gap-1.5 ${
                        preferredSide === opt.value
                          ? 'bg-[#007AFF]/10 border-[#007AFF] text-[#007AFF]'
                          : 'bg-slate-50 border-slate-200 text-slate-600 hover:border-slate-300'
                      }`}
                    >
                      {opt.value !== 'random' && (
                        <span
                          className={`w-2.5 h-2.5 rounded-full border ${
                            opt.value === 'white'
                              ? 'bg-white border-slate-400'
                              : 'bg-slate-900 border-slate-900'
                          }`}
                        />
                      )}
                      <span>{opt.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 mb-2">
                  <Clock className="w-3.5 h-3.5 text-[#007AFF]" />
                  <span>Tổng thời gian mỗi bên</span>
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {GAME_TIME_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setGameTimeSeconds(opt.value)}
                      className={`px-2.5 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                        gameTimeSeconds === opt.value
                          ? 'bg-[#007AFF]/10 border-[#007AFF] text-[#007AFF]'
                          : 'bg-slate-50 border-slate-200 text-slate-600 hover:border-slate-300'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 mb-2">
                  <Timer className="w-3.5 h-3.5 text-[#007AFF]" />
                  <span>Thời gian mỗi nước</span>
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {MOVE_TIMEOUT_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setMoveTimeoutSeconds(opt.value)}
                      className={`px-2.5 py-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                        moveTimeoutSeconds === opt.value
                          ? 'bg-[#007AFF]/10 border-[#007AFF] text-[#007AFF]'
                          : 'bg-slate-50 border-slate-200 text-slate-600 hover:border-slate-300'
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
              className="w-full py-3 rounded-xl bg-[#007AFF] hover:bg-[#0062CC] disabled:bg-slate-200 disabled:text-slate-400 text-white font-semibold text-sm flex items-center justify-center gap-2 transition cursor-pointer disabled:cursor-not-allowed shadow-sm"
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
            className={`bg-white border border-slate-200/90 rounded-2xl p-4 sm:p-5 shadow-[0_4px_20px_rgba(15,23,42,0.04)] flex-col justify-between space-y-4 ${
              mobileMode === 'join' ? 'flex' : 'hidden md:flex'
            }`}
          >
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-slate-900 font-bold text-lg">
                <DoorOpen className="w-5 h-5 text-[#007AFF]" />
                <h2>Vào phòng bằng mã</h2>
              </div>

              <div>
                <label htmlFor="room-code" className="block text-xs font-semibold text-slate-500 mb-2">
                  Mã phòng (6 ký tự)
                </label>
                <input
                  id="room-code"
                  type="text"
                  value={roomCode}
                  onChange={(e) => setRoomCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))}
                  maxLength={6}
                  placeholder="ABCDEF"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 text-center text-2xl font-mono font-bold tracking-[0.35em] text-[#007AFF] placeholder:text-slate-300 placeholder:tracking-[0.2em] focus:outline-none focus:bg-white focus:border-[#007AFF] transition uppercase"
                />
              </div>

              <p className="text-xs text-slate-500 leading-relaxed">
                Nhập mã phòng từ người tạo trên <strong className="text-slate-700">Chess-iOS</strong>{' '}
                hoặc <strong className="text-slate-700">Chess-Web</strong>. Bạn sẽ tự động vào bên{' '}
                <strong className="text-slate-700">phe còn lại</strong> của phòng.
              </p>
            </div>

            <button
              type="submit"
              disabled={submittingAction !== null}
              className="w-full py-3 rounded-xl bg-[#007AFF] hover:bg-[#0062CC] disabled:bg-slate-200 disabled:text-slate-400 text-white font-semibold text-sm flex items-center justify-center gap-2 transition cursor-pointer disabled:cursor-not-allowed shadow-sm"
            >
              {submittingAction === 'join' ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Đang vào phòng...</span>
                </>
              ) : (
                <>
                  <DoorOpen className="w-4 h-4" />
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
