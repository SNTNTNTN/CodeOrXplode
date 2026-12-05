import {
  DEFAULT_STRIKE_PENALTY_MS,
  type AdminAuthState,
  type AdminLoginResult,
  type BoothAdapter,
  type DifficultyLevel,
  type LeaderboardEntry,
  type OfflineResultImport,
  type SpectatorListener,
  type SpectatorSnapshot,
} from './booth-contract';
import { createMockBoothAdapter } from './mock-booth-adapter';
import {
  fetchLiveSpectatorSnapshot,
  mapServerDifficulty,
  mapServerSessionToSummary,
  pollLiveSpectator,
  type ServerSpectatorSession,
} from '../spectator/live-spectator-adapter';

export type BoothMode = 'live' | 'mock';

export interface LiveBoothAdapterOptions {
  readonly apiBaseUrl?: string;
  readonly pollIntervalMs?: number;
  readonly storageKey?: string;
  readonly fetchImpl?: typeof fetch;
}

interface StoredAdminToken {
  readonly token: string;
  readonly expiresAtMs: number;
}

interface ServerErrorBody {
  readonly error?: string;
  readonly message?: string;
}

interface ServerOfflineResult {
  readonly importId: string;
  readonly sessionId: string;
  readonly eventId: string | null;
  readonly playerName: string;
  readonly mode: string;
  readonly difficulty: string;
  readonly claimedElapsedMs: number;
  readonly claimedStrikes: number;
  readonly claimedScoreMs: number | null;
  readonly replayedValid: boolean;
  readonly validationErrors: readonly string[];
  readonly status: 'pending' | 'approved' | 'rejected' | 'duplicate';
  readonly reason?: string;
  readonly submittedAtMs: number;
  readonly reviewedAtMs?: number;
}

const DEFAULT_TOKEN_STORAGE_KEY = 'codeorxplode.admin.token';

function toServerDifficulty(difficulty: DifficultyLevel): 'easy' | 'medium' | 'hard' {
  if (difficulty === 'normal') {
    return 'medium';
  }
  return difficulty;
}

function readStoredToken(storageKey: string): StoredAdminToken | null {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) {
      return null;
    }
    const raw = window.sessionStorage.getItem(storageKey);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as Partial<StoredAdminToken>;
    if (typeof parsed.token !== 'string' || typeof parsed.expiresAtMs !== 'number') {
      return null;
    }
    return { token: parsed.token, expiresAtMs: parsed.expiresAtMs };
  } catch {
    return null;
  }
}

function writeStoredToken(storageKey: string, value: StoredAdminToken | null): void {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) {
      return;
    }
    if (!value) {
      window.sessionStorage.removeItem(storageKey);
      return;
    }
    window.sessionStorage.setItem(storageKey, JSON.stringify(value));
  } catch {
    return;
  }
}

async function readJsonSafe<T>(response: Response): Promise<T | null> {
  try {
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

function mapServerOfflineResult(raw: ServerOfflineResult, fallbackEventId: string): OfflineResultImport {
  const claimedScoreMs =
    typeof raw.claimedScoreMs === 'number'
      ? raw.claimedScoreMs
      : raw.claimedElapsedMs + raw.claimedStrikes * DEFAULT_STRIKE_PENALTY_MS;

  return {
    importId: raw.importId,
    sessionId: raw.sessionId,
    eventId: raw.eventId ?? fallbackEventId,
    playerName: raw.playerName,
    mode: 'solo',
    difficulty: mapServerDifficulty(raw.difficulty),
    claimedElapsedMs: raw.claimedElapsedMs,
    claimedStrikes: raw.claimedStrikes,
    claimedScoreMs,
    replayedValid: raw.replayedValid,
    validationErrors: raw.validationErrors,
    status: raw.status,
    reason: raw.reason,
    submittedAtMs: raw.submittedAtMs,
    reviewedAtMs: raw.reviewedAtMs,
  };
}

export function resolveBoothMode(): BoothMode {
  if (typeof window !== 'undefined') {
    const param = new URLSearchParams(window.location.search).get('booth');
    if (param === 'live' || param === 'mock') {
      return param;
    }
  }

  const envMode = import.meta.env.VITE_BOOTH_MODE;
  if (envMode === 'live' || envMode === 'mock') {
    return envMode;
  }

  return import.meta.env.PROD ? 'live' : 'mock';
}

export function createLiveBoothAdapter(options: LiveBoothAdapterOptions = {}): BoothAdapter {
  const apiBaseUrl = options.apiBaseUrl ?? '';
  const pollIntervalMs = options.pollIntervalMs ?? 1500;
  const storageKey = options.storageKey ?? DEFAULT_TOKEN_STORAGE_KEY;
  const fetchImpl = options.fetchImpl ?? fetch;
  const fallback = createMockBoothAdapter({ initialAuthenticated: true });

  let authToken: StoredAdminToken | null = readStoredToken(storageKey);
  let featuredSessionOverride: string | null | undefined = undefined;
  let currentEventId = 'live-server';
  let currentEventName = 'Code or Explode';
  let cachedTopRecord: LeaderboardEntry | null = null;
  let latestSnapshot: SpectatorSnapshot | null = null;
  const listeners = new Set<SpectatorListener>();
  let stopPolling: (() => void) | null = null;

  function activeToken(): StoredAdminToken | null {
    if (!authToken) {
      authToken = readStoredToken(storageKey);
    }
    if (authToken && authToken.expiresAtMs <= Date.now()) {
      authToken = null;
      writeStoredToken(storageKey, null);
    }
    return authToken;
  }

  function clearToken(): void {
    authToken = null;
    writeStoredToken(storageKey, null);
  }

  function requireAdminHeaders(): Record<string, string> {
    const current = activeToken();
    if (!current) {
      throw new Error('Admin session expired. Sign in again.');
    }
    return { Authorization: `Bearer ${current.token}` };
  }

  async function syncEventMeta(): Promise<void> {
    const settings = await fallback.getSettings();
    currentEventId = settings.eventId;
    currentEventName = settings.eventName;
    const rows = await fallback.getLeaderboard({ difficulty: settings.difficulty, limit: 1 });
    cachedTopRecord = rows.find((row) => row.outcome === 'solved') ?? null;
  }

  void syncEventMeta();

  async function requestJson<T>(
    path: string,
    init: RequestInit = {},
    requireAuth = false,
  ): Promise<T> {
    const headers: Record<string, string> = {
      ...(requireAuth ? requireAdminHeaders() : {}),
      ...(init.headers as Record<string, string> | undefined),
    };
    const response = await fetchImpl(`${apiBaseUrl}${path}`, { ...init, headers });
    const payload = await readJsonSafe<T & ServerErrorBody>(response);

    if (!response.ok) {
      if (response.status === 401 && requireAuth) {
        clearToken();
        throw new Error(payload?.message ?? 'Admin session expired. Sign in again.');
      }
      throw new Error(payload?.message ?? payload?.error ?? `Request failed with HTTP ${response.status}`);
    }

    if (payload === null) {
      throw new Error(`Unexpected empty response from ${path}`);
    }
    return payload;
  }

  function dispatchSnapshot(snapshot: SpectatorSnapshot): void {
    latestSnapshot = snapshot;
    for (const listener of listeners) {
      listener(snapshot);
    }
  }

  async function refreshSpectatorNow(): Promise<SpectatorSnapshot> {
    await syncEventMeta();
    const snapshot = await fetchLiveSpectatorSnapshot({
      selectedSessionId: featuredSessionOverride,
      eventId: currentEventId,
      eventName: currentEventName,
      topRecord: cachedTopRecord,
      recentModuleEvents: latestSnapshot?.recentModuleEvents ?? [],
      apiBaseUrl,
      fetchImpl,
    });
    dispatchSnapshot(snapshot);
    return snapshot;
  }

  function ensurePolling(): void {
    if (stopPolling || listeners.size === 0) {
      return;
    }
    stopPolling = pollLiveSpectator(
      (snapshot) => {
        dispatchSnapshot(snapshot);
      },
      {
        intervalMs: pollIntervalMs,
        apiBaseUrl,
        fetchImpl,
        getSelectedSessionId: () => featuredSessionOverride,
        getEventId: () => currentEventId,
        getEventName: () => currentEventName,
        getTopRecord: () => cachedTopRecord,
      },
    );
  }

  function teardownPollingIfIdle(): void {
    if (listeners.size === 0 && stopPolling) {
      stopPolling();
      stopPolling = null;
    }
  }

  return {
    isMock: false,

    async getAuthState(): Promise<AdminAuthState> {
      const current = activeToken();
      return {
        authenticated: current !== null,
        expiresAtMs: current?.expiresAtMs ?? null,
      };
    },

    async loginAdmin(password: string): Promise<AdminLoginResult> {
      const response = await fetchImpl(`${apiBaseUrl}/api/admin/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });

      const body = await readJsonSafe<{
        token?: string;
        expiresAtMs?: number;
        error?: string;
        message?: string;
      }>(response);

      if (response.ok && typeof body?.token === 'string' && typeof body.expiresAtMs === 'number') {
        authToken = { token: body.token, expiresAtMs: body.expiresAtMs };
        writeStoredToken(storageKey, authToken);
        return { ok: true, token: authToken.token, expiresAtMs: authToken.expiresAtMs };
      }

      if (response.status === 503 || body?.error === 'ADMIN_DISABLED') {
        return {
          ok: false,
          reason: 'disabled',
          message: body?.message ?? 'Admin login is disabled on the server (set ADMIN_PASSWORD).',
        };
      }

      if (response.status === 429 || body?.error === 'RATE_LIMITED') {
        const retryHeader = Number(response.headers.get('Retry-After'));
        const retryAfterMs = Number.isFinite(retryHeader) && retryHeader > 0 ? retryHeader * 1000 : 60_000;
        return {
          ok: false,
          reason: 'rate-limited',
          message: body?.message ?? 'Too many failed login attempts. Try again shortly.',
          retryAfterMs,
        };
      }

      return {
        ok: false,
        reason: 'invalid',
        message: body?.message ?? 'Incorrect admin password.',
      };
    },

    async logoutAdmin(): Promise<void> {
      clearToken();
    },

    async listEvents() {
      return fallback.listEvents();
    },

    async createEvent(eventName: string) {
      const next = await fallback.createEvent(eventName);
      await syncEventMeta();
      return next;
    },

    async selectEvent(eventId: string) {
      const next = await fallback.selectEvent(eventId);
      await syncEventMeta();
      return next;
    },

    async closeEvent(eventId: string) {
      await fallback.closeEvent(eventId);
      await syncEventMeta();
    },

    async getModuleCatalog() {
      return fallback.getModuleCatalog();
    },

    async getSettings() {
      const settings = await fallback.getSettings();
      currentEventId = settings.eventId;
      currentEventName = settings.eventName;
      return settings;
    },

    async updateSettings(patch) {
      const next = await fallback.updateSettings(patch);
      await syncEventMeta();
      return next;
    },

    async startRound(playerName = 'Booth Demo') {
      const settings = await fallback.getSettings();
      const created = await requestJson<{
        sessionId: string;
        playerToken: string;
        session: ServerSpectatorSession;
      }>('/api/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nickname: playerName,
          difficulty: toServerDifficulty(settings.difficulty),
        }),
      });

      const started = await requestJson<{ session: ServerSpectatorSession }>(
        `/api/sessions/${encodeURIComponent(created.sessionId)}/start`,
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${created.playerToken}` },
        },
      );

      featuredSessionOverride = created.sessionId;
      const summary = mapServerSessionToSummary(started.session, currentEventId);
      void refreshSpectatorNow().catch(() => undefined);
      return summary;
    },

    async resetSession(sessionId: string) {
      await requestJson<{ session: ServerSpectatorSession }>(
        `/api/admin/sessions/${encodeURIComponent(sessionId)}/reset`,
        { method: 'POST' },
        true,
      );
      if (featuredSessionOverride === sessionId) {
        featuredSessionOverride = undefined;
      }
      void refreshSpectatorNow().catch(() => undefined);
    },

    async resetSpectator() {
      featuredSessionOverride = null;
      await refreshSpectatorNow().catch(() => undefined);
    },

    async resetEvent(newEventName?: string) {
      const next = await fallback.resetEvent(newEventName);
      featuredSessionOverride = null;
      await syncEventMeta();
      return next;
    },

    async selectFeaturedSession(sessionId: string | null) {
      featuredSessionOverride = sessionId;
      await refreshSpectatorNow().catch(() => undefined);
    },

    async getRewardInventory() {
      return fallback.getRewardInventory();
    },

    async updateRewardConfig(update) {
      return fallback.updateRewardConfig(update);
    },

    async getRewardClaims() {
      return fallback.getRewardClaims();
    },

    async confirmRewardClaim(claimId: string) {
      return fallback.confirmRewardClaim(claimId);
    },

    async getLeaderboard(query) {
      const rows = await fallback.getLeaderboard(query);
      if (!query?.difficulty || query.difficulty === 'normal') {
        cachedTopRecord = rows.find((row) => row.outcome === 'solved') ?? cachedTopRecord;
      }
      return rows;
    },

    async getOfflineResults(): Promise<readonly OfflineResultImport[]> {
      const payload = await requestJson<{ results?: readonly ServerOfflineResult[] }>(
        '/api/admin/offline-results',
        { method: 'GET' },
        true,
      );
      return (payload.results ?? []).map((entry) => mapServerOfflineResult(entry, currentEventId));
    },

    async importOfflineResult(rawPayload: string): Promise<OfflineResultImport> {
      const payload = await requestJson<{ result: ServerOfflineResult }>(
        '/api/admin/offline-results/import',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ payload: rawPayload }),
        },
        true,
      );
      return mapServerOfflineResult(payload.result, currentEventId);
    },

    async approveOfflineResult(importId: string): Promise<OfflineResultImport> {
      const payload = await requestJson<{ result: ServerOfflineResult }>(
        `/api/admin/offline-results/${encodeURIComponent(importId)}/approve`,
        { method: 'POST' },
        true,
      );
      return mapServerOfflineResult(payload.result, currentEventId);
    },

    async rejectOfflineResult(importId: string, reason: string): Promise<OfflineResultImport> {
      const payload = await requestJson<{ result: ServerOfflineResult }>(
        `/api/admin/offline-results/${encodeURIComponent(importId)}/reject`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ reason }),
        },
        true,
      );
      return mapServerOfflineResult(payload.result, currentEventId);
    },

    async getEventStats() {
      return fallback.getEventStats();
    },

    async exportStatsCsv() {
      return fallback.exportStatsCsv();
    },

    async getSpectatorSnapshot(sessionId?: string) {
      await syncEventMeta();
      const targetSession = sessionId !== undefined ? sessionId : featuredSessionOverride;
      const snapshot = await fetchLiveSpectatorSnapshot({
        selectedSessionId: targetSession,
        eventId: currentEventId,
        eventName: currentEventName,
        topRecord: cachedTopRecord,
        recentModuleEvents: latestSnapshot?.recentModuleEvents ?? [],
        apiBaseUrl,
        fetchImpl,
      });
      latestSnapshot = snapshot;
      return snapshot;
    },

    subscribeSpectator(listener: SpectatorListener) {
      listeners.add(listener);
      ensurePolling();
      return () => {
        listeners.delete(listener);
        teardownPollingIfIdle();
      };
    },
  };
}

export function resolveDefaultBoothAdapter(): BoothAdapter {
  return resolveBoothMode() === 'live' ? createLiveBoothAdapter() : createMockBoothAdapter();
}

export const defaultBoothAdapter: BoothAdapter = resolveDefaultBoothAdapter();
