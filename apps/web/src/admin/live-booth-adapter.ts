import {
  DEFAULT_STRIKE_PENALTY_MS,
  type AdminAuthState,
  type AdminLoginResult,
  type BoothAdapter,
  type DifficultyLevel,
  type DraftEventSettings,
  type EventStats,
  type EventSummary,
  type LeaderboardEntry,
  type LeaderboardQuery,
  type ModuleCatalogEntry,
  type NewRewardInput,
  type OfflineResultImport,
  type PublicEventsResult,
  type RewardClaim,
  type RewardInventorySummary,
  type RewardItem,
  type RewardPolicyUpdate,
  type SessionResultImport,
  type SpectatorListener,
  type SpectatorSnapshot,
} from './booth-contract';
import { createMockBoothAdapter } from './mock-booth-adapter';
import {
  readStoredAdminToken,
  writeStoredAdminToken,
  type StoredAdminToken,
} from './admin-session-storage';
import { GAME_MODULE_IDS, moduleRegistry } from '../modules/registry';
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

interface ServerErrorBody {
  readonly error?: string;
  readonly message?: string;
}

interface ServerEventSettings {
  readonly eventId: string;
  readonly eventName: string;
  readonly mode: 'solo';
  readonly durationMs: number;
  readonly difficulty: string;
  readonly activeModuleTypes: readonly string[];
  readonly moduleCount: number;
  readonly maxStrikes: number;
  readonly strikePenaltyMs: number;
  readonly acceptingSessions: boolean;
}

interface ServerLeaderboardEntry {
  readonly rank: number;
  readonly resultId: string;
  readonly sessionId: string;
  readonly eventId: string;
  readonly playerName: string;
  readonly mode: 'solo';
  readonly difficulty: string;
  readonly outcome?: 'solved' | 'failed';
  readonly solvedModules: number;
  readonly totalModules?: number;
  readonly elapsedMs: number;
  readonly strikes: number;
  readonly penaltyMs: number;
  readonly scoreMs: number;
  readonly source: 'online' | 'offline-qr';
  readonly completedAtMs: number;
}

interface ServerImportedSession {
  readonly sessionId: string;
  readonly nickname: string;
  readonly status: string;
  readonly strikes: number;
  readonly scoreMs: number | null;
  readonly solvedModuleIds: readonly string[];
  readonly modules: readonly { readonly moduleId: string }[];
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

const LIVE_MODULE_CATALOG: readonly ModuleCatalogEntry[] = GAME_MODULE_IDS.map((moduleType) => ({
  moduleType,
  label: moduleRegistry[moduleType]?.label ?? moduleType,
  productionReady: true,
}));

function toServerDifficulty(difficulty: DifficultyLevel): 'easy' | 'medium' | 'hard' {
  if (difficulty === 'normal') {
    return 'medium';
  }
  return difficulty;
}

function mapServerSettings(raw: ServerEventSettings): DraftEventSettings {
  return {
    eventId: raw.eventId,
    eventName: raw.eventName,
    durationMs: raw.durationMs,
    difficulty: mapServerDifficulty(raw.difficulty),
    activeModuleTypes: [...raw.activeModuleTypes],
    moduleCount: raw.moduleCount,
    maxStrikes: raw.maxStrikes,
    strikePenaltyMs: raw.strikePenaltyMs,
    acceptingSessions: raw.acceptingSessions,
  };
}

function mapServerLeaderboardEntry(raw: ServerLeaderboardEntry): LeaderboardEntry {
  return {
    rank: raw.rank,
    resultId: raw.resultId,
    sessionId: raw.sessionId,
    eventId: raw.eventId,
    playerName: raw.playerName,
    mode: raw.mode,
    difficulty: mapServerDifficulty(raw.difficulty),
    outcome: raw.outcome ?? 'solved',
    solvedModules: raw.solvedModules,
    totalModules: raw.totalModules ?? raw.solvedModules,
    elapsedMs: raw.elapsedMs,
    strikes: raw.strikes,
    penaltyMs: raw.penaltyMs,
    scoreMs: raw.scoreMs,
    source: raw.source,
    completedAtMs: raw.completedAtMs,
  };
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

function eventQuerySuffix(eventId: string | null): string {
  return eventId ? `?eventId=${encodeURIComponent(eventId)}` : '';
}

export function resolveBoothMode(): BoothMode {
  if (import.meta.env.PROD) {
    return 'live';
  }

  if (typeof window !== 'undefined') {
    const param = new URLSearchParams(window.location.search).get('booth');
    if (param === 'live' || param === 'mock') {
      return param;
    }
  }

  const envMode = import.meta.env?.VITE_BOOTH_MODE;
  if (envMode === 'live' || envMode === 'mock') {
    return envMode;
  }

  return 'mock';
}

export function createLiveBoothAdapter(options: LiveBoothAdapterOptions = {}): BoothAdapter {
  const apiBaseUrl = options.apiBaseUrl ?? '';
  const pollIntervalMs = options.pollIntervalMs ?? 1500;
  const storageKey = options.storageKey ?? DEFAULT_TOKEN_STORAGE_KEY;
  const fetchImpl = options.fetchImpl ?? fetch;

  interface SpectatorChannel {
    readonly key: string;
    readonly requestedEventId?: string;
    resolvedEventId: string;
    eventName: string;
    topRecord: LeaderboardEntry | null;
    latestSnapshot: SpectatorSnapshot | null;
    readonly listeners: Set<SpectatorListener>;
    stop: (() => void) | null;
  }

  let authToken: StoredAdminToken | null = readStoredAdminToken(storageKey);
  let featuredSessionOverride: string | null | undefined = undefined;
  let selectedEventId: string | null = null;
  let cachedEvents: readonly EventSummary[] = [];
  let currentEventId = '1';
  let currentEventName = 'Code or Explode';
  let currentDifficulty: DifficultyLevel = 'easy';
  let cachedTopRecord: LeaderboardEntry | null = null;
  let latestSnapshot: SpectatorSnapshot | null = null;
  const channels = new Map<string, SpectatorChannel>();

  function hasBrowserStorage(): boolean {
    return typeof document !== 'undefined' || (typeof window !== 'undefined' && Boolean(window.sessionStorage));
  }

  function activeToken(): StoredAdminToken | null {
    if (hasBrowserStorage()) {
      authToken = readStoredAdminToken(storageKey);
    }
    if (authToken && authToken.expiresAtMs <= Date.now()) {
      authToken = null;
      writeStoredAdminToken(storageKey, null);
    }
    return authToken;
  }

  function clearToken(): void {
    authToken = null;
    writeStoredAdminToken(storageKey, null);
  }

  function requireAdminHeaders(): Record<string, string> {
    const current = activeToken();
    if (!current) {
      throw new Error('Admin session expired. Sign in again.');
    }
    return { Authorization: `Bearer ${current.token}` };
  }

  async function requestResponse(
    path: string,
    init: RequestInit = {},
    requireAuth = false,
  ): Promise<Response> {
    const headers: Record<string, string> = {
      ...(requireAuth ? requireAdminHeaders() : {}),
      ...(init.headers as Record<string, string> | undefined),
    };
    return fetchImpl(`${apiBaseUrl}${path}`, { ...init, headers });
  }

  async function requestJson<T>(
    path: string,
    init: RequestInit = {},
    requireAuth = false,
  ): Promise<T> {
    const response = await requestResponse(path, init, requireAuth);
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

  async function requestText(
    path: string,
    init: RequestInit = {},
    requireAuth = false,
  ): Promise<string> {
    const response = await requestResponse(path, init, requireAuth);
    if (!response.ok) {
      const payload = await readJsonSafe<ServerErrorBody>(response);
      if (response.status === 401 && requireAuth) {
        clearToken();
        throw new Error(payload?.message ?? 'Admin session expired. Sign in again.');
      }
      throw new Error(payload?.message ?? payload?.error ?? `Request failed with HTTP ${response.status}`);
    }
    return response.text();
  }

  async function fetchActiveSettings(eventId?: string): Promise<DraftEventSettings> {
    const payload = await requestJson<{ settings: ServerEventSettings }>(
      `/api/settings${eventQuerySuffix(eventId ?? null)}`,
      { method: 'GET' },
    );
    const settings = mapServerSettings(payload.settings);
    if (!eventId) {
      currentEventId = settings.eventId;
      currentEventName = settings.eventName;
      currentDifficulty = settings.difficulty;
      if (selectedEventId === currentEventId) {
        selectedEventId = null;
      }
    }
    return settings;
  }

  async function fetchLeaderboardRows(query: LeaderboardQuery = {}): Promise<LeaderboardEntry[]> {
    const params = new URLSearchParams();
    if (query.eventId) {
      params.set('eventId', query.eventId);
    }
    if (query.difficulty) {
      params.set('difficulty', toServerDifficulty(query.difficulty));
    }
    if (query.limit !== undefined) {
      params.set('limit', String(query.limit));
    }
    const queryString = params.toString();
    const path = queryString ? `/api/leaderboard?${queryString}` : '/api/leaderboard';
    const payload = await requestJson<{ entries?: readonly ServerLeaderboardEntry[] }>(path, {
      method: 'GET',
    });
    return (payload.entries ?? []).map(mapServerLeaderboardEntry);
  }

  async function syncEventMeta(
    eventId?: string,
  ): Promise<{ settings: DraftEventSettings; topRecord: LeaderboardEntry | null }> {
    const settings = await fetchActiveSettings(eventId);
    const rows = await fetchLeaderboardRows({
      eventId: settings.eventId,
      difficulty: settings.difficulty,
      limit: 1,
    });
    const topRecord = rows.find((row) => row.outcome === 'solved') ?? null;
    if (!eventId) {
      cachedTopRecord = topRecord;
    }
    const key = eventId ?? '';
    const channel = channels.get(key);
    if (channel) {
      channel.resolvedEventId = settings.eventId;
      channel.eventName = settings.eventName;
      channel.topRecord = topRecord;
    }
    return { settings, topRecord };
  }

  void syncEventMeta().catch(() => undefined);

  function dispatchChannelSnapshot(channel: SpectatorChannel, snapshot: SpectatorSnapshot): void {
    channel.latestSnapshot = snapshot;
    if (!channel.requestedEventId) {
      latestSnapshot = snapshot;
    }
    for (const listener of channel.listeners) {
      listener(snapshot);
    }
  }

  async function refreshChannelNow(channel: SpectatorChannel): Promise<SpectatorSnapshot> {
    const { settings, topRecord } = await syncEventMeta(channel.requestedEventId);
    const snapshot = await fetchLiveSpectatorSnapshot({
      selectedSessionId:
        settings.eventId === currentEventId ? featuredSessionOverride : undefined,
      eventId: settings.eventId,
      eventName: settings.eventName,
      topRecord,
      recentModuleEvents: channel.latestSnapshot?.recentModuleEvents ?? [],
      apiBaseUrl,
      fetchImpl,
    });
    dispatchChannelSnapshot(channel, snapshot);
    return snapshot;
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
    latestSnapshot = snapshot;
    const defaultChannel = channels.get('');
    if (defaultChannel) {
      dispatchChannelSnapshot(defaultChannel, snapshot);
    }
    for (const channel of channels.values()) {
      if (channel.requestedEventId && channel.requestedEventId === currentEventId) {
        void refreshChannelNow(channel).catch(() => undefined);
      }
    }
    return snapshot;
  }

  function getOrCreateChannel(eventId?: string): SpectatorChannel {
    const key = eventId ?? '';
    const existing = channels.get(key);
    if (existing) {
      return existing;
    }
    const created: SpectatorChannel = {
      key,
      requestedEventId: eventId,
      resolvedEventId: eventId ?? currentEventId,
      eventName: eventId && eventId !== currentEventId ? 'Code or Explode' : currentEventName,
      topRecord: eventId && eventId !== currentEventId ? null : cachedTopRecord,
      latestSnapshot: null,
      listeners: new Set(),
      stop: null,
    };
    channels.set(key, created);
    return created;
  }

  function ensureChannelPolling(channel: SpectatorChannel): void {
    if (channel.stop || channel.listeners.size === 0) {
      return;
    }
    void syncEventMeta(channel.requestedEventId).catch(() => undefined);
    channel.stop = pollLiveSpectator(
      (snapshot) => {
        void syncEventMeta(channel.requestedEventId).catch(() => undefined);
        dispatchChannelSnapshot(channel, snapshot);
      },
      {
        intervalMs: pollIntervalMs,
        apiBaseUrl,
        fetchImpl,
        getSelectedSessionId: () =>
          channel.resolvedEventId === currentEventId ? featuredSessionOverride : undefined,
        getEventId: () => channel.resolvedEventId,
        getEventName: () => channel.eventName,
        getTopRecord: () => channel.topRecord,
      },
    );
  }

  function teardownChannelIfIdle(channel: SpectatorChannel): void {
    if (channel.listeners.size === 0) {
      if (channel.stop) {
        channel.stop();
        channel.stop = null;
      }
      channels.delete(channel.key);
    }
  }

  function targetAdminEventId(): string | null {
    if (selectedEventId && selectedEventId !== currentEventId) {
      return selectedEventId;
    }
    return null;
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

    async verifyAdminSession(): Promise<boolean> {
      const current = activeToken();
      if (!current) {
        return false;
      }
      try {
        const response = await requestResponse('/api/admin/settings', { method: 'GET' }, true);
        if (response.status === 401) {
          clearToken();
          return false;
        }
        return response.ok;
      } catch {
        return false;
      }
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
        writeStoredAdminToken(storageKey, authToken);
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

    async listEvents(): Promise<readonly EventSummary[]> {
      const payload = await requestJson<{ events: readonly EventSummary[] }>(
        '/api/admin/events',
        { method: 'GET' },
        true,
      );
      cachedEvents = payload.events;
      if (selectedEventId && !cachedEvents.some((item) => item.eventId === selectedEventId)) {
        selectedEventId = null;
      }
      return cachedEvents;
    },

    async listPublicEvents(): Promise<PublicEventsResult> {
      const payload = await requestJson<PublicEventsResult>('/api/events', { method: 'GET' });
      cachedEvents = payload.events;
      return payload;
    },

    async createEvent(eventName: string): Promise<DraftEventSettings> {
      const payload = await requestJson<{ settings: ServerEventSettings }>(
        '/api/admin/events',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ eventName: eventName.trim() }),
        },
        true,
      );
      selectedEventId = null;
      featuredSessionOverride = null;
      const settings = mapServerSettings(payload.settings);
      currentEventId = settings.eventId;
      currentEventName = settings.eventName;
      currentDifficulty = settings.difficulty;
      cachedTopRecord = null;
      void refreshSpectatorNow().catch(() => undefined);
      return settings;
    },

    async selectEvent(eventId: string): Promise<DraftEventSettings> {
      const events = cachedEvents.length > 0 ? cachedEvents : await this.listEvents();
      const target = events.find((item) => item.eventId === eventId);
      if (!target) {
        throw new Error(`Event not found: ${eventId}`);
      }
      if (target.status === 'active') {
        const payload = await requestJson<{ settings: ServerEventSettings }>(
          `/api/admin/events/${encodeURIComponent(eventId)}/select`,
          { method: 'POST' },
          true,
        );
        selectedEventId = null;
        featuredSessionOverride = null;
        const settings = mapServerSettings(payload.settings);
        currentEventId = settings.eventId;
        currentEventName = settings.eventName;
        currentDifficulty = settings.difficulty;
        cachedTopRecord = null;
        void refreshSpectatorNow().catch(() => undefined);
        return settings;
      }
      selectedEventId = target.eventId;
      const payload = await requestJson<{ settings: ServerEventSettings }>(
        `/api/admin/settings${eventQuerySuffix(target.eventId)}`,
        { method: 'GET' },
        true,
      );
      return mapServerSettings(payload.settings);
    },

    async closeEvent(eventId: string): Promise<void> {
      const payload = await requestJson<{ settings: ServerEventSettings }>(
        `/api/admin/events/${encodeURIComponent(eventId)}/close`,
        { method: 'POST' },
        true,
      );
      selectedEventId = null;
      featuredSessionOverride = null;
      const settings = mapServerSettings(payload.settings);
      currentEventId = settings.eventId;
      currentEventName = settings.eventName;
      currentDifficulty = settings.difficulty;
      cachedTopRecord = null;
      void refreshSpectatorNow().catch(() => undefined);
    },

    async getModuleCatalog(): Promise<readonly ModuleCatalogEntry[]> {
      return LIVE_MODULE_CATALOG;
    },

    async getSettings(eventId?: string): Promise<DraftEventSettings> {
      if (eventId) {
        return fetchActiveSettings(eventId);
      }
      const inspectedId = targetAdminEventId();
      if (inspectedId) {
        const payload = await requestJson<{ settings: ServerEventSettings }>(
          `/api/admin/settings${eventQuerySuffix(inspectedId)}`,
          { method: 'GET' },
          true,
        );
        return mapServerSettings(payload.settings);
      }
      return fetchActiveSettings();
    },

    async updateSettings(patch): Promise<DraftEventSettings> {
      const body: Record<string, unknown> = {};
      if (patch.eventName !== undefined) body.eventName = patch.eventName;
      if (patch.durationMs !== undefined) body.durationMs = patch.durationMs;
      if (patch.difficulty !== undefined) body.difficulty = toServerDifficulty(patch.difficulty);
      if (patch.activeModuleTypes !== undefined) body.activeModuleTypes = patch.activeModuleTypes;
      if (patch.moduleCount !== undefined) body.moduleCount = patch.moduleCount;
      if (patch.maxStrikes !== undefined) body.maxStrikes = patch.maxStrikes;
      if (patch.strikePenaltyMs !== undefined) body.strikePenaltyMs = patch.strikePenaltyMs;
      if (patch.acceptingSessions !== undefined) body.acceptingSessions = patch.acceptingSessions;

      const payload = await requestJson<{ settings: ServerEventSettings }>(
        '/api/admin/settings',
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        },
        true,
      );
      const settings = mapServerSettings(payload.settings);
      currentEventId = settings.eventId;
      currentEventName = settings.eventName;
      void syncEventMeta().catch(() => undefined);
      return settings;
    },

    async startRound(playerName = 'Booth Demo') {
      const settings = await fetchActiveSettings();
      const created = await requestJson<{
        sessionId: string;
        playerToken: string;
        session: ServerSpectatorSession;
      }>('/api/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nickname: playerName,
          eventId: settings.eventId,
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

    async resetEvent(newEventName?: string): Promise<DraftEventSettings> {
      const body = newEventName?.trim() ? { eventName: newEventName.trim() } : {};
      const payload = await requestJson<{ settings: ServerEventSettings }>(
        '/api/admin/events/reset',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        },
        true,
      );
      selectedEventId = null;
      featuredSessionOverride = null;
      const settings = mapServerSettings(payload.settings);
      currentEventId = settings.eventId;
      currentEventName = settings.eventName;
      cachedTopRecord = null;
      void refreshSpectatorNow().catch(() => undefined);
      return settings;
    },

    async selectFeaturedSession(sessionId: string | null) {
      featuredSessionOverride = sessionId;
      await refreshSpectatorNow().catch(() => undefined);
    },

    async getRewardInventory(): Promise<RewardInventorySummary> {
      return requestJson<RewardInventorySummary>(
        `/api/admin/rewards${eventQuerySuffix(targetAdminEventId())}`,
        { method: 'GET' },
        true,
      );
    },

    async createReward(input: NewRewardInput): Promise<RewardItem> {
      const payload = await requestJson<{ reward: RewardItem }>(
        '/api/admin/rewards',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: input.name.trim(),
            tier: input.tier.trim() || 'standard',
            initialStock: input.initialStock,
            thresholdDescription: input.thresholdDescription.trim(),
            maxScoreMs: input.maxScoreMs ?? null,
            enabled: input.enabled ?? true,
          }),
        },
        true,
      );
      return payload.reward;
    },

    async updateRewardConfig(update: RewardPolicyUpdate): Promise<RewardInventorySummary> {
      return requestJson<RewardInventorySummary>(
        '/api/admin/rewards/config',
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(update),
        },
        true,
      );
    },

    async getRewardClaims(): Promise<readonly RewardClaim[]> {
      const payload = await requestJson<{ claims: readonly RewardClaim[] }>(
        `/api/admin/claims${eventQuerySuffix(targetAdminEventId())}`,
        { method: 'GET' },
        true,
      );
      return payload.claims;
    },

    async confirmRewardClaim(claimId: string): Promise<RewardClaim> {
      const payload = await requestJson<{ claim: RewardClaim }>(
        `/api/admin/claims/${encodeURIComponent(claimId)}/confirm`,
        { method: 'POST' },
        true,
      );
      return payload.claim;
    },

    async getLeaderboard(query?: LeaderboardQuery): Promise<readonly LeaderboardEntry[]> {
      const rows = await fetchLeaderboardRows(query);
      if (!query?.eventId && (!query?.difficulty || query.difficulty === currentDifficulty)) {
        cachedTopRecord = rows.find((row) => row.outcome === 'solved') ?? null;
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

    async importSessionResult(rawPayload: string): Promise<SessionResultImport> {
      const payload = await requestJson<{ session: ServerImportedSession }>(
        '/api/admin/sessions/offline-import',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ payload: rawPayload }),
        },
        true,
      );
      const { session } = payload;
      return {
        sessionId: session.sessionId,
        playerName: session.nickname,
        status: session.status,
        strikes: session.strikes,
        scoreMs: session.scoreMs,
        solvedCount: session.solvedModuleIds.length,
        totalCount: new Set(session.modules.map((module) => module.moduleId)).size,
      };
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

    async getEventStats(eventId?: string): Promise<EventStats> {
      const payload = await requestJson<{ stats: EventStats }>(
        `/api/admin/stats${eventQuerySuffix(eventId ?? targetAdminEventId())}`,
        { method: 'GET' },
        true,
      );
      return payload.stats;
    },

    async exportStatsCsv(): Promise<string> {
      return requestText(
        `/api/admin/stats/export.csv${eventQuerySuffix(targetAdminEventId())}`,
        { method: 'GET' },
        true,
      );
    },

    async getSpectatorSnapshot(sessionId?: string, eventId?: string) {
      const { settings, topRecord } = await syncEventMeta(eventId);
      const targetSession =
        sessionId !== undefined
          ? sessionId
          : settings.eventId === currentEventId
            ? featuredSessionOverride
            : undefined;
      const channel = channels.get(eventId ?? '');
      const snapshot = await fetchLiveSpectatorSnapshot({
        selectedSessionId: targetSession,
        eventId: settings.eventId,
        eventName: settings.eventName,
        topRecord,
        recentModuleEvents:
          channel?.latestSnapshot?.recentModuleEvents ??
          (eventId ? [] : latestSnapshot?.recentModuleEvents ?? []),
        apiBaseUrl,
        fetchImpl,
      });
      if (!eventId) {
        latestSnapshot = snapshot;
      }
      if (channel) {
        channel.latestSnapshot = snapshot;
      }
      return snapshot;
    },

    subscribeSpectator(listener: SpectatorListener, eventId?: string) {
      const channel = getOrCreateChannel(eventId);
      channel.listeners.add(listener);
      ensureChannelPolling(channel);
      return () => {
        channel.listeners.delete(listener);
        teardownChannelIfIdle(channel);
      };
    },
  };
}

export function resolveDefaultBoothAdapter(): BoothAdapter {
  if (import.meta.env.PROD) {
    return createLiveBoothAdapter();
  }
  return resolveBoothMode() === 'live' ? createLiveBoothAdapter() : createMockBoothAdapter();
}

export const defaultBoothAdapter: BoothAdapter = resolveDefaultBoothAdapter();
