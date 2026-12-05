import type { RoundSettings } from '@codeorxplode/game-engine';
import type { GameSession } from '@codeorxplode/shared';

export type PlayerMode = RoundSettings['mode'];

export type PlayerRole = 'solo' | 'defuser' | 'expert';

export type LobbyStatus = 'waiting' | 'started';

export interface Participant {
  readonly participantId: string;
  readonly nickname: string;
  readonly role: PlayerRole;
  readonly ready: boolean;
}

export interface PlayerSession {
  readonly sessionId: GameSession['sessionId'];
  readonly mode: PlayerMode;
  readonly joinCode: string | null;
  readonly status: LobbyStatus;
  readonly participants: readonly Participant[];
}

export interface SessionMembership {
  readonly session: PlayerSession;
  readonly participantId: string;
}

export interface CreateSessionRequest {
  readonly nickname: string;
  readonly mode: PlayerMode;
}

export interface JoinSessionRequest {
  readonly nickname: string;
  readonly joinCode: string;
}

export type SessionErrorCode = 'SESSION_NOT_FOUND' | 'SESSION_FULL' | 'PARTICIPANT_NOT_FOUND' | 'NOT_ALLOWED' | 'NOT_READY';

export class SessionAdapterError extends Error {
  readonly code: SessionErrorCode;

  constructor(code: SessionErrorCode, message: string) {
    super(message);
    this.name = 'SessionAdapterError';
    this.code = code;
  }
}
