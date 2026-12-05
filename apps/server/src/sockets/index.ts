import type { Server as SocketIOServer, Socket } from 'socket.io';
import { SessionError, type SessionService, type SessionUpdate } from '../sessions/index.js';

export const SPECTATOR_ALL_ROOM = 'spectator:all';

export function playerRoom(sessionId: string): string {
  return `player:${sessionId}`;
}

export function spectatorRoom(sessionId: string): string {
  return `spectator:${sessionId}`;
}

type Ack = (response: unknown) => void;

interface PlayerCredentials {
  sessionId?: unknown;
  token?: unknown;
}

interface SocketData {
  playerTokens: Map<string, string>;
}

function readPayload(payload: unknown): Record<string, unknown> {
  return typeof payload === 'object' && payload !== null ? (payload as Record<string, unknown>) : {};
}

function errorResponse(error: unknown): { ok: false; error: string; message?: string } {
  if (error instanceof SessionError) {
    return { ok: false, error: error.code, message: error.message };
  }
  console.error(error);
  return { ok: false, error: 'INTERNAL_ERROR' };
}

function onEvent(socket: Socket, event: string, handler: (payload: Record<string, unknown>) => unknown): void {
  socket.on(event, (payload: unknown, ack?: unknown) => {
    const reply: Ack = typeof ack === 'function' ? (ack as Ack) : () => undefined;
    try {
      reply({ ok: true, ...(handler(readPayload(payload)) as object) });
    } catch (error) {
      reply(errorResponse(error));
    }
  });
}

export function broadcastUpdate(io: SocketIOServer, update: SessionUpdate): void {
  const rooms = [playerRoom(update.sessionId), spectatorRoom(update.sessionId), SPECTATOR_ALL_ROOM];
  io.to(rooms).emit('game:snapshot', { sessionId: update.sessionId, session: update.session });
  for (const event of update.events) {
    const { type, ...details } = event;
    io.to(rooms).emit(type, { sessionId: update.sessionId, ...details });
  }
}

export function registerSocketHandlers(io: SocketIOServer, sessions: SessionService): () => void {
  const unsubscribe = sessions.subscribe((update) => broadcastUpdate(io, update));

  io.on('connection', (socket) => {
    const data = socket.data as SocketData;
    data.playerTokens = new Map();

    function requirePlayer(sessionId: unknown): { sessionId: string; token: string } {
      const token = typeof sessionId === 'string' ? data.playerTokens.get(sessionId) : undefined;
      if (typeof sessionId !== 'string' || token === undefined) {
        throw new SessionError('UNAUTHORIZED', 'Join the session with session:join first');
      }
      return { sessionId, token };
    }

    onEvent(socket, 'session:join', (payload) => {
      const { sessionId, token } = payload as PlayerCredentials;
      sessions.authorize(sessionId, token);
      const session = sessions.get(sessionId);
      data.playerTokens.set(session.sessionId, token as string);
      void socket.join(playerRoom(session.sessionId));
      return { session };
    });

    onEvent(socket, 'session:start', (payload) => {
      const { sessionId, token } = requirePlayer(payload.sessionId);
      const { session, events } = sessions.start(sessionId, token);
      return { session, events };
    });

    onEvent(socket, 'module:action', (payload) => {
      const { sessionId, token } = requirePlayer(payload.sessionId);
      const { actionId, moduleId, revision } = payload;
      return sessions.submitAction(sessionId, token, { actionId, moduleId, revision, payload: payload.payload });
    });

    onEvent(socket, 'spectator:join', (payload) => {
      if (payload.sessionId === undefined) {
        void socket.join(SPECTATOR_ALL_ROOM);
        return { sessions: sessions.listActive() };
      }
      const session = sessions.get(payload.sessionId);
      void socket.join(spectatorRoom(session.sessionId));
      return { session };
    });

    onEvent(socket, 'spectator:leave', (payload) => {
      void socket.leave(typeof payload.sessionId === 'string' ? spectatorRoom(payload.sessionId) : SPECTATOR_ALL_ROOM);
      return {};
    });
  });

  return unsubscribe;
}
