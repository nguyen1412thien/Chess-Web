import { useCallback, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { GameRoom } from './components/GameRoom';
import { Lobby } from './components/Lobby';
import { ApiError, getRoomState } from './services/api';
import { clearSession, loadSession, saveSession } from './services/storage';
import type { JoinOrCreateRoomResponse, RoomState, Side, StoredSession } from './types/chess';

function getRoomCodeFromUrl(): string {
  try {
    const params = new URLSearchParams(window.location.search);
    return (params.get('room') ?? '').trim().toUpperCase();
  } catch {
    return '';
  }
}

export function App() {
  const [restoring, setRestoring] = useState(true);
  const [activeRoom, setActiveRoom] = useState<{
    room: RoomState;
    session: StoredSession;
  } | null>(null);
  const [initialRoomCode] = useState(() => getRoomCodeFromUrl());

  useEffect(() => {
    let cancelled = false;

    const restore = async () => {
      const saved = loadSession();
      if (!saved) {
        if (!cancelled) setRestoring(false);
        return;
      }

      try {
        const room = await getRoomState(saved.code, saved.playerToken);
        if (cancelled) return;
        const resolvedSide = room.localSide ?? saved.localSide;
        const nextSession: StoredSession = { ...saved, localSide: resolvedSide };
        saveSession(nextSession);
        setActiveRoom({ room, session: nextSession });
      } catch (err) {
        if (cancelled) return;
        if (err instanceof ApiError && (err.status === 404 || err.status === 401 || err.status === 403)) {
          clearSession();
        } else {
          // If server is temporarily unreachable, clear stale session only on explicit 404/401/403;
          // otherwise let user re-enter from Lobby cleanly.
          clearSession();
        }
      } finally {
        if (!cancelled) setRestoring(false);
      }
    };

    void restore();

    return () => {
      cancelled = true;
    };
  }, []);

  const handleEnterRoom = useCallback((data: JoinOrCreateRoomResponse, playerName: string) => {
    const session: StoredSession = {
      code: data.code,
      playerToken: data.playerToken,
      localSide: data.localSide,
      playerName,
    };
    saveSession(session);
    setActiveRoom({ room: data, session });

    // Clean ?room=... from URL after entering
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has('room')) {
        url.searchParams.delete('room');
        window.history.replaceState({}, '', url.pathname + url.search);
      }
    } catch {
      // Ignore history error
    }
  }, []);

  const handleRoomSync = useCallback((_room: RoomState, localSide: Side) => {
    setActiveRoom((prev) => {
      if (!prev) return prev;
      if (prev.session.localSide === localSide) return prev;
      const updatedSession: StoredSession = { ...prev.session, localSide };
      saveSession(updatedSession);
      return { ...prev, session: updatedSession };
    });
  }, []);

  const handleLeaveRoom = useCallback(() => {
    clearSession();
    setActiveRoom(null);
  }, []);

  if (restoring) {
    return (
      <div className="min-h-screen bg-stone-950 text-stone-200 flex flex-col items-center justify-center gap-3 p-4">
        <Loader2 className="w-7 h-7 animate-spin text-emerald-400" />
        <p className="text-sm text-stone-400">Đang khôi phục phiên chơi...</p>
      </div>
    );
  }

  if (activeRoom) {
    return (
      <GameRoom
        initialRoom={activeRoom.room}
        playerToken={activeRoom.session.playerToken}
        initialLocalSide={activeRoom.session.localSide}
        onRoomSync={handleRoomSync}
        onLeaveRoom={handleLeaveRoom}
      />
    );
  }

  return <Lobby initialRoomCode={initialRoomCode} onEnterRoom={handleEnterRoom} />;
}

export default App;
