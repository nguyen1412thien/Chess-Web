import { useCallback, useEffect, useRef, useState } from 'react';
import { WS_BASE_URL } from '../services/api';
import type { ClientWsMessage, ServerWsMessage, WsConnectionStatus } from '../types/chess';

interface UseChessSocketOptions {
  code: string | null;
  playerToken: string | null;
  onMessage: (message: ServerWsMessage) => void;
}

const PING_INTERVAL_MS = 25_000;
const INITIAL_BACKOFF_MS = 1_000;
const MAX_BACKOFF_MS = 10_000;

export function useChessSocket({ code, playerToken, onMessage }: UseChessSocketOptions) {
  const [status, setStatus] = useState<WsConnectionStatus>('disconnected');
  const wsRef = useRef<WebSocket | null>(null);
  const onMessageRef = useRef(onMessage);
  onMessageRef.current = onMessage;

  useEffect(() => {
    if (!code || !playerToken) {
      setStatus('disconnected');
      return;
    }

    let disposed = false;
    let backoffMs = INITIAL_BACKOFF_MS;
    let reconnectTimer: number | null = null;
    let pingTimer: number | null = null;

    const clearTimers = () => {
      if (reconnectTimer !== null) {
        window.clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      if (pingTimer !== null) {
        window.clearInterval(pingTimer);
        pingTimer = null;
      }
    };

    const connect = (isReconnect: boolean) => {
      if (disposed) return;
      setStatus(isReconnect ? 'reconnecting' : 'connecting');

      const wsUrl = `${WS_BASE_URL}/rooms/${encodeURIComponent(code)}?token=${encodeURIComponent(
        playerToken,
      )}`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        if (disposed) {
          ws.close();
          return;
        }
        backoffMs = INITIAL_BACKOFF_MS;
        setStatus('connected');

        pingTimer = window.setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'ping' }));
          }
        }, PING_INTERVAL_MS);
      };

      ws.onmessage = (event) => {
        if (disposed) return;
        try {
          const parsed = JSON.parse(String(event.data)) as ServerWsMessage;
          onMessageRef.current(parsed);
        } catch {
          // Ignore malformed frame
        }
      };

      ws.onerror = () => {
        // onclose handles reconnect
      };

      ws.onclose = () => {
        clearTimers();
        if (wsRef.current === ws) {
          wsRef.current = null;
        }
        if (disposed) {
          setStatus('disconnected');
          return;
        }
        setStatus('reconnecting');
        const delay = backoffMs;
        backoffMs = Math.min(backoffMs * 2, MAX_BACKOFF_MS);
        reconnectTimer = window.setTimeout(() => connect(true), delay);
      };
    };

    connect(false);

    return () => {
      disposed = true;
      clearTimers();
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      setStatus('disconnected');
    };
  }, [code, playerToken]);

  const send = useCallback((message: ClientWsMessage): boolean => {
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      return false;
    }
    ws.send(JSON.stringify(message));
    return true;
  }, []);

  return { status, send };
}
