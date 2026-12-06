import type { Difficulty, StateValue } from '@codeorxplode/game-engine';
import type { ReconcileTransport, ServerActionRequest, ServerActionResponse } from '../../offline/index.js';

export const SESSIONS_PATH = '/api/sessions';
export const SESSION_REQUEST_TIMEOUT_MS = 6_000;

export type SessionViewStatus = 'waiting' | 'playing' | 'solved' | 'failed' | 'abandoned';

export interface SessionModuleView {
  readonly instanceId: string;
  readonly moduleId: string;
  readonly face: string;
  readonly slot: number;
  readonly publicState: StateValue;
}

export interface SessionOfflineInfo {
  readonly seed: string;
  readonly strikePenaltyMs: number;
}

export interface SessionOfflineAction {
  readonly actionId: string;
  readonly moduleId: string;
  readonly revision: number;
  readonly atMs: number;
  readonly payload: unknown;
}

export interface SessionView {
  readonly sessionId: string;
  readonly eventId?: string | null;
  readonly nickname: string;
  readonly attempt?: number | null;
  readonly difficulty: Difficulty;
  readonly status: SessionViewStatus;
  readonly engineVersion: string;
  readonly revision: number;
  readonly strikes: number;
  readonly maxStrikes: number;
  readonly solvedModuleIds: readonly string[];
  readonly modules: readonly SessionModuleView[];
  readonly serverTimeMs: number;
  readonly startedAtMs: number | null;
  readonly deadlineAtMs: number | null;
  readonly endedAtMs: number | null;
  readonly scoreMs: number | null;
  readonly reason: string | null;
  readonly offline?: SessionOfflineInfo;
}

export interface CreatedSession {
  readonly sessionId: string;
  readonly playerToken: string;
  readonly session: SessionView;
}

export type ActionResponse = ServerActionResponse<SessionView>;

export class SessionApiError extends Error {
  constructor(
    readonly status: number | null,
    message: string,
  ) {
    super(message);
    this.name = 'SessionApiError';
  }

  get unreachable(): boolean {
    return this.status === null || this.status >= 500;
  }
}

export interface SessionApi {
  create(nickname: string, eventId: string, participantId?: string): Promise<CreatedSession>;
  start(sessionId: string, token: string): Promise<SessionView>;
  get(sessionId: string, token: string): Promise<SessionView>;
  sendAction(sessionId: string, token: string, action: ServerActionRequest): Promise<ActionResponse>;
  sendOfflineActions(sessionId: string, token: string, actions: readonly SessionOfflineAction[]): Promise<SessionView>;
}

async function request<T>(fetchImpl: typeof fetch, path: string, init: RequestInit, token?: string): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), SESSION_REQUEST_TIMEOUT_MS);
  let response: Response;
  try {
    response = await fetchImpl(path, {
      ...init,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });
  } catch {
    throw new SessionApiError(null, 'The server could not be reached');
  } finally {
    clearTimeout(timer);
  }
  const body = (await response.json().catch(() => undefined)) as (T & { message?: string }) | undefined;
  if (!response.ok || body === undefined) {
    throw new SessionApiError(response.status, body?.message ?? `Request failed with status ${response.status}`);
  }
  return body;
}

export function createSessionApi(fetchImpl: typeof fetch = globalThis.fetch.bind(globalThis)): SessionApi {
  const sessionPath = (sessionId: string) => `${SESSIONS_PATH}/${encodeURIComponent(sessionId)}`;
  return {
    create: (nickname, eventId, participantId) =>
      request<CreatedSession>(fetchImpl, SESSIONS_PATH, {
        method: 'POST',
        body: JSON.stringify({ nickname, eventId, ...(participantId ? { participantId } : {}) }),
      }),
    async start(sessionId, token) {
      const body = await request<{ session: SessionView }>(fetchImpl, `${sessionPath(sessionId)}/start`, { method: 'POST', body: '{}' }, token);
      return body.session;
    },
    async get(sessionId, token) {
      const body = await request<{ session: SessionView }>(fetchImpl, sessionPath(sessionId), { method: 'GET' }, token);
      return body.session;
    },
    sendAction: (sessionId, token, action) =>
      request<ActionResponse>(fetchImpl, `${sessionPath(sessionId)}/actions`, { method: 'POST', body: JSON.stringify(action) }, token),
    async sendOfflineActions(sessionId, token, actions) {
      const body = await request<{ session: SessionView }>(
        fetchImpl, `${sessionPath(sessionId)}/offline-actions`, { method: 'POST', body: JSON.stringify({ actions }) }, token,
      );
      return body.session;
    },
  };
}

export function createReconcileTransport(
  api: SessionApi,
  token: string,
  onResponse: (before: SessionView, request: ServerActionRequest, response: ActionResponse) => void,
): ReconcileTransport<SessionView> {
  let latest: SessionView | undefined;
  return {
    async fetchSession(sessionId) {
      latest = await api.get(sessionId, token);
      return latest;
    },
    async sendAction(sessionId, action) {
      const before = latest;
      const response = await api.sendAction(sessionId, token, action);
      latest = response.session;
      if (before) {
        onResponse(before, action, response);
      }
      return response;
    },
  };
}
