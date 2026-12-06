import type { GameOutcome, Side } from '../types/chess';

export const GAME_TIME_OPTIONS: Array<{ value: number; label: string }> = [
  { value: 0, label: 'Không giới hạn' },
  { value: 180, label: '3 phút' },
  { value: 300, label: '5 phút' },
  { value: 600, label: '10 phút' },
  { value: 900, label: '15 phút' },
  { value: 1800, label: '30 phút' },
];

export const MOVE_TIMEOUT_OPTIONS: Array<{ value: number; label: string }> = [
  { value: 0, label: 'Không giới hạn' },
  { value: 15, label: '15 giây' },
  { value: 30, label: '30 giây' },
  { value: 60, label: '60 giây' },
  { value: 90, label: '90 giây' },
  { value: 120, label: '120 giây' },
];

export function formatSeconds(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds)) {
    return '∞';
  }
  const clamped = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = clamped % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatClockTime(timestampMs: number): string {
  try {
    return new Date(timestampMs).toLocaleTimeString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export function sideLabel(side: Side): string {
  return side === 'white' ? 'Trắng' : 'Đen';
}

export function formatOutcome(
  outcome: GameOutcome,
  localSide?: Side,
): { title: string; reason: string; tone: 'win' | 'loss' | 'draw' } {
  const reasonMap: Record<GameOutcome['type'], string> = {
    checkmate: 'Chiếu hết',
    stalemate: 'Hòa do hết nước đi (Stalemate)',
    threefoldRepetition: 'Hòa do lặp lại thế cờ 3 lần',
    insufficientMaterial: 'Hòa do không đủ lực lượng chiếu hết',
    fiftyMoveRule: 'Hòa theo luật 50 nước',
    resignation: 'Xin thua',
    timeout: 'Hết thời gian',
  };

  const reason = reasonMap[outcome.type] ?? 'Ván đấu kết thúc';

  if (outcome.winner === null) {
    return {
      title: 'Ván đấu hòa',
      reason,
      tone: 'draw',
    };
  }

  if (localSide) {
    const isWin = outcome.winner === localSide;
    return {
      title: isWin ? 'Bạn đã thắng!' : 'Bạn đã thua',
      reason: `${reason} — Bên ${sideLabel(outcome.winner)} thắng`,
      tone: isWin ? 'win' : 'loss',
    };
  }

  return {
    title: `Bên ${sideLabel(outcome.winner)} thắng!`,
    reason,
    tone: 'draw',
  };
}
