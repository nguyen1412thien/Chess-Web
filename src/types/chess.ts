export type Side = 'white' | 'black';

export type RoomStatus = 'waiting' | 'countdown' | 'playing' | 'finished';

export type OutcomeType =
  | 'checkmate'
  | 'stalemate'
  | 'threefoldRepetition'
  | 'insufficientMaterial'
  | 'fiftyMoveRule'
  | 'resignation'
  | 'timeout';

export interface RematchOffer {
  id: string;
  fromSide: Side;
  swapSides: boolean;
}

export interface RoomMove {
  uci: string;
  san: string;
  by: Side;
  fen: string;
  timestampMs: number;
}

export interface GameOutcome {
  type: OutcomeType;
  winner: Side | null;
}

export interface ChatMessage {
  id: string;
  senderSide: Side;
  senderName: string;
  text: string;
  timestampMs: number;
}

export interface RoomState {
  id: string;
  code: string;
  status: RoomStatus;
  whiteName: string | null;
  blackName: string | null;
  localSide?: Side;
  supportsRematch: boolean;
  rematchOffer: RematchOffer | null;
  fen: string;
  turn: Side;
  inCheck: boolean;
  moves: RoomMove[];
  outcome: GameOutcome | null;
  gameTimeSeconds: number;
  moveTimeoutSeconds: number;
  whiteRemainingSeconds: number | null;
  blackRemainingSeconds: number | null;
  moveRemainingSeconds: number | null;
  turnStartedAtMs: number | null;
  countdownEndsAtMs?: number | null;
  countdownRemainingSeconds?: number | null;
  serverTimeMs: number;
  chat: ChatMessage[];
}

export interface JoinOrCreateRoomResponse extends RoomState {
  playerToken: string;
  localSide: Side;
}

export interface StoredSession {
  code: string;
  playerToken: string;
  localSide: Side;
  playerName: string;
}

export type WsConnectionStatus = 'connecting' | 'connected' | 'reconnecting' | 'disconnected';

export type ServerWsMessage =
  | { type: 'room_state'; room: RoomState }
  | { type: 'player_joined'; joinedSide: Side; playerName: string; room: RoomState }
  | { type: 'move_made'; move: RoomMove; room: RoomState }
  | { type: 'game_over'; outcome: GameOutcome; room: RoomState }
  | { type: 'rematch_updated'; rematch: RematchOffer | null; room: RoomState }
  | { type: 'countdown_finished'; room: RoomState }
  | { type: 'chat_message'; message: ChatMessage }
  | { type: 'pong'; serverTimeMs: number }
  | { type: 'error'; code: string; message: string };

export type ClientWsMessage =
  | { type: 'ping' }
  | { type: 'move'; uci: string }
  | { type: 'resign' }
  | { type: 'rematch'; action: 'offer' | 'accept' | 'decline'; swapSides?: boolean }
  | { type: 'chat'; text: string };
