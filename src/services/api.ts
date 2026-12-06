import type { JoinOrCreateRoomResponse, RoomState, Side } from '../types/chess';

export const API_BASE_URL =
  (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/+$/, '') ||
  'https://chess-server-40aq.onrender.com/api';

export const WS_BASE_URL =
  (import.meta.env.VITE_WS_BASE_URL as string | undefined)?.replace(/\/+$/, '') ||
  'wss://chess-server-40aq.onrender.com/ws';

export const SERVER_ROOT_URL = API_BASE_URL.replace(/\/api$/, '');

export class ApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

async function requestJson<T>(url: string, init?: RequestInit, timeoutMs = 45000): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(url, {
      ...init,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
    });

    const text = await res.text();
    let data: Record<string, unknown> | null = null;
    if (text) {
      try {
        data = JSON.parse(text) as Record<string, unknown>;
      } catch {
        data = null;
      }
    }

    if (!res.ok) {
      const msg =
        (data && typeof data.message === 'string' && data.message) ||
        (data && typeof data.error === 'string' && data.error) ||
        `Lỗi máy chủ (${res.status})`;
      const code = data && typeof data.code === 'string' ? data.code : undefined;
      throw new ApiError(msg, res.status, code);
    }

    return data as T;
  } catch (err) {
    if (err instanceof ApiError) {
      throw err;
    }
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new ApiError(
        'Máy chủ phản hồi chậm (có thể đang khởi động lại). Vui lòng thử lại sau vài giây.',
        408,
      );
    }
    throw new ApiError('Không thể kết nối tới máy chủ. Vui lòng kiểm tra mạng và thử lại.', 0);
  } finally {
    window.clearTimeout(timer);
  }
}

export async function checkServerHealth(timeoutMs = 15000): Promise<boolean> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${SERVER_ROOT_URL}/health`, {
      method: 'GET',
      signal: controller.signal,
    });
    return res.ok;
  } catch {
    return false;
  } finally {
    window.clearTimeout(timer);
  }
}

export async function createRoom(
  playerName: string,
  gameTimeSeconds: number,
  moveTimeoutSeconds: number,
  side?: Side,
): Promise<JoinOrCreateRoomResponse> {
  return requestJson<JoinOrCreateRoomResponse>(`${API_BASE_URL}/rooms`, {
    method: 'POST',
    body: JSON.stringify({
      playerName: playerName.trim(),
      gameTimeSeconds,
      moveTimeoutSeconds,
      ...(side ? { side } : {}),
    }),
  });
}

export async function joinRoom(code: string, playerName: string): Promise<JoinOrCreateRoomResponse> {
  const normalizedCode = code.trim().toUpperCase();
  return requestJson<JoinOrCreateRoomResponse>(
    `${API_BASE_URL}/rooms/${encodeURIComponent(normalizedCode)}/join`,
    {
      method: 'POST',
      body: JSON.stringify({
        playerName: playerName.trim(),
      }),
    },
  );
}

export async function getRoomState(code: string, playerToken: string): Promise<RoomState> {
  const normalizedCode = code.trim().toUpperCase();
  return requestJson<RoomState>(`${API_BASE_URL}/rooms/${encodeURIComponent(normalizedCode)}`, {
    method: 'GET',
    headers: {
      'X-Player-Token': playerToken,
    },
  });
}

export async function postMove(code: string, playerToken: string, uci: string): Promise<RoomState> {
  return requestJson<RoomState>(
    `${API_BASE_URL}/rooms/${encodeURIComponent(code)}/moves`,
    {
      method: 'POST',
      headers: { 'X-Player-Token': playerToken },
      body: JSON.stringify({ uci, token: playerToken }),
    },
    15000,
  );
}

export async function postResign(code: string, playerToken: string): Promise<RoomState> {
  return requestJson<RoomState>(
    `${API_BASE_URL}/rooms/${encodeURIComponent(code)}/resign`,
    {
      method: 'POST',
      headers: { 'X-Player-Token': playerToken },
      body: JSON.stringify({ token: playerToken }),
    },
    15000,
  );
}

export async function postRematch(
  code: string,
  playerToken: string,
  action: 'offer' | 'accept' | 'decline',
  swapSides?: boolean,
): Promise<RoomState> {
  return requestJson<RoomState>(
    `${API_BASE_URL}/rooms/${encodeURIComponent(code)}/rematch`,
    {
      method: 'POST',
      headers: { 'X-Player-Token': playerToken },
      body: JSON.stringify({ action, swapSides, token: playerToken }),
    },
    15000,
  );
}

export async function postChat(code: string, playerToken: string, text: string): Promise<void> {
  await requestJson<unknown>(
    `${API_BASE_URL}/rooms/${encodeURIComponent(code)}/chat`,
    {
      method: 'POST',
      headers: { 'X-Player-Token': playerToken },
      body: JSON.stringify({ text, token: playerToken }),
    },
    15000,
  );
}
