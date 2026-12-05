import { JOIN_CODE_ALPHABET, JOIN_CODE_LENGTH } from '../player-input.js';
import { getLobbyReadiness } from '../lobby-state.js';
import type { SessionAdapter, SessionListener } from './session-adapter.js';
import { SessionAdapterError, type Participant, type PlayerSession, type SessionMembership } from './session-types.js';

export const MOCK_PARTNER_NICKNAMES = { defuser: 'Mock Defuser', expert: 'Mock Expert' } as const;

export const DEFAULT_PARTNER_JOIN_DELAY_MS = 8000;

const MAX_JOIN_CODE_ATTEMPTS = 100;

export interface MockSessionAdapterOptions {
  readonly random?: () => number;
  readonly partnerJoinDelayMs?: number | null;
  readonly unknownJoinCode?: 'host-mock-session' | 'reject';
}

export function createMockSessionAdapter(options: MockSessionAdapterOptions = {}): SessionAdapter {
  const random = options.random ?? Math.random;
  const partnerJoinDelayMs = options.partnerJoinDelayMs === undefined ? DEFAULT_PARTNER_JOIN_DELAY_MS : options.partnerJoinDelayMs;
  const unknownJoinCode = options.unknownJoinCode ?? 'host-mock-session';
  const sessions = new Map<string, PlayerSession>();
  const listeners = new Map<string, Set<SessionListener>>();
  let idCounter = 0;

  const nextId = (prefix: string) => `mock-${prefix}-${++idCounter}`;

  const generateJoinCode = (): string => {
    const usedCodes = new Set([...sessions.values()].map((session) => session.joinCode));
    for (let attempt = 0; attempt < MAX_JOIN_CODE_ATTEMPTS; attempt++) {
      const code = Array.from({ length: JOIN_CODE_LENGTH }, () => JOIN_CODE_ALPHABET[Math.floor(random() * JOIN_CODE_ALPHABET.length)]).join('');
      if (!usedCodes.has(code)) {
        return code;
      }
    }
    throw new Error('Mock session adapter could not generate a unique join code.');
  };

  const requireSession = (sessionId: string): PlayerSession => {
    const session = sessions.get(sessionId);
    if (!session) {
      throw new SessionAdapterError('SESSION_NOT_FOUND', 'This session does not exist or has expired.');
    }
    return session;
  };

  const save = (session: PlayerSession): PlayerSession => {
    sessions.set(session.sessionId, session);
    listeners.get(session.sessionId)?.forEach((listener) => listener(session));
    return session;
  };

  const createParticipant = (nickname: string, role: Participant['role'], ready: boolean): Participant => ({
    participantId: nextId('participant'),
    nickname,
    role,
    ready,
  });

  const addParticipant = (sessionId: string, participant: Participant): PlayerSession => {
    const session = requireSession(sessionId);
    return save({ ...session, participants: [...session.participants, participant] });
  };

  const findSessionByJoinCode = (joinCode: string): PlayerSession | undefined =>
    [...sessions.values()].find((session) => session.joinCode === joinCode);

  return {
    kind: 'mock',

    async createSession({ nickname, mode }): Promise<SessionMembership> {
      const host = createParticipant(nickname, mode === 'solo' ? 'solo' : 'defuser', false);
      const session = save({
        sessionId: nextId('session'),
        mode,
        joinCode: mode === 'duo' ? generateJoinCode() : null,
        status: 'waiting',
        participants: [host],
      });
      if (mode === 'duo' && partnerJoinDelayMs !== null) {
        setTimeout(() => {
          const current = sessions.get(session.sessionId);
          if (current && !current.participants.some((participant) => participant.role === 'expert')) {
            addParticipant(session.sessionId, createParticipant(MOCK_PARTNER_NICKNAMES.expert, 'expert', true));
          }
        }, partnerJoinDelayMs);
      }
      return { session, participantId: host.participantId };
    },

    async joinSession({ nickname, joinCode }): Promise<SessionMembership> {
      let session = findSessionByJoinCode(joinCode);
      if (!session && unknownJoinCode === 'reject') {
        throw new SessionAdapterError('SESSION_NOT_FOUND', 'No session uses this join code.');
      }
      session ??= save({
        sessionId: nextId('session'),
        mode: 'duo',
        joinCode,
        status: 'waiting',
        participants: [createParticipant(MOCK_PARTNER_NICKNAMES.defuser, 'defuser', true)],
      });
      if (session.status !== 'waiting' || session.participants.some((participant) => participant.role === 'expert')) {
        throw new SessionAdapterError('SESSION_FULL', 'This session already has an Expert.');
      }
      const expert = createParticipant(nickname, 'expert', false);
      return { session: addParticipant(session.sessionId, expert), participantId: expert.participantId };
    },

    async getSession(sessionId) {
      return requireSession(sessionId);
    },

    async setReady(sessionId, participantId, ready) {
      const session = requireSession(sessionId);
      if (!session.participants.some((participant) => participant.participantId === participantId)) {
        throw new SessionAdapterError('PARTICIPANT_NOT_FOUND', 'You are not part of this session.');
      }
      return save({
        ...session,
        participants: session.participants.map((participant) =>
          participant.participantId === participantId ? { ...participant, ready } : participant),
      });
    },

    async startRound(sessionId, participantId) {
      const session = requireSession(sessionId);
      const readiness = getLobbyReadiness(session, participantId);
      if (!readiness.isStarter) {
        throw new SessionAdapterError('NOT_ALLOWED', 'Only the Solo player or the Defuser can start the round.');
      }
      if (!readiness.canStart) {
        throw new SessionAdapterError('NOT_READY', 'Every player must be present and ready.');
      }
      return save({ ...session, status: 'started' });
    },

    subscribe(sessionId, listener) {
      const sessionListeners = listeners.get(sessionId) ?? new Set<SessionListener>();
      sessionListeners.add(listener);
      listeners.set(sessionId, sessionListeners);
      return () => {
        sessionListeners.delete(listener);
      };
    },
  };
}
