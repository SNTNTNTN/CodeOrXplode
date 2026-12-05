import type { CreateSessionRequest, JoinSessionRequest, PlayerSession, SessionMembership } from './session-types.js';

export type SessionListener = (session: PlayerSession) => void;

export interface SessionAdapter {
  readonly kind: 'mock' | 'api';
  createSession(request: CreateSessionRequest): Promise<SessionMembership>;
  joinSession(request: JoinSessionRequest): Promise<SessionMembership>;
  getSession(sessionId: string): Promise<PlayerSession>;
  setReady(sessionId: string, participantId: string, ready: boolean): Promise<PlayerSession>;
  startRound(sessionId: string, participantId: string): Promise<PlayerSession>;
  subscribe(sessionId: string, listener: SessionListener): () => void;
}
