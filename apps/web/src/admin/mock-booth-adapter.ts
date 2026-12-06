import {
  DEFAULT_MODULE_COUNT_BY_DIFFICULTY,
  DEFAULT_STRIKE_PENALTY_MS,
  type AdminAuthState,
  type AdminLoginResult,
  type BoothAdapter,
  type ConnectionState,
  type DifficultyLevel,
  type DraftEventSettings,
  type EventStats,
  type EventSummary,
  type LeaderboardEntry,
  type LeaderboardQuery,
  type ModuleCatalogEntry,
  type NewRewardInput,
  type OfflineResultImport,
  type RewardClaim,
  type RewardInventorySummary,
  type RewardItem,
  type RewardPolicyUpdate,
  type SpectatorListener,
  type SpectatorModuleEvent,
  type SpectatorSessionSummary,
  type SpectatorSnapshot,
} from './booth-contract';
import { rankLeaderboardEntries } from '../leaderboard/leaderboard-ranking';
import { GAME_MODULE_IDS, moduleRegistry } from '../modules/registry';
import { calculateRewardWindowStatus } from './rewards/reward-quota';
import {
  validateEventSettings,
  validateNewEventName,
  validateRewardPolicyUpdate,
} from './settings-validation';
import {
  clearStoredAdminToken,
  readStoredAdminToken,
  writeStoredAdminToken,
} from './admin-session-storage';
import { buildEventPlayPath } from '../game/player-paths';

interface StoredResult {
  readonly resultId: string;
  readonly sessionId: string;
  readonly eventId: string;
  readonly participantId: string;
  readonly playerName: string;
  readonly mode: 'solo';
  readonly difficulty: DifficultyLevel;
  readonly outcome: 'solved' | 'failed';
  readonly solvedModules: number;
  readonly totalModules: number;
  readonly elapsedMs: number;
  readonly strikes: number;
  readonly penaltyMs: number;
  readonly scoreMs: number;
  readonly source: 'online' | 'offline-qr';
  readonly completedAtMs: number;
}

interface StoredRewardItemConfig {
  readonly rewardId: string;
  readonly name: string;
  readonly tier: string;
  readonly initialStock: number;
  readonly claimedBeforeWindow: number;
  readonly claimedInCurrentWindow: number;
  readonly thresholdDescription: string;
  readonly enabled: boolean;
}

interface StoredEventRecord {
  readonly summary: EventSummary;
  readonly settings: DraftEventSettings;
  readonly rewardEventStartAtMs: number;
  readonly rewardEventDurationMs: number;
  readonly rewardTotalWindows: number;
  readonly rewardCurrentWindowIndex: number;
  readonly rewardItems: readonly StoredRewardItemConfig[];
}

export interface MockBoothOptions {
  readonly nowMs?: () => number;
  readonly connectionState?: ConnectionState;
  readonly adminPassword?: string;
  readonly initialAuthenticated?: boolean;
  readonly storageKey?: string;
}

export const MOCK_ADMIN_PASSWORD = 'booth-admin';

const DEFAULT_MOCK_TOKEN_STORAGE_KEY = 'codeorxplode.mock.admin.token';
const TOKEN_TTL_MS = 2 * 60 * 60 * 1000;
const MAX_FAILED_LOGINS = 5;
const FAILED_LOGIN_WINDOW_MS = 15 * 60 * 1000;

const DEFAULT_CATALOG: readonly ModuleCatalogEntry[] = GAME_MODULE_IDS.map((moduleType) => ({
  moduleType,
  label: moduleRegistry[moduleType]?.label ?? moduleType,
  productionReady: true,
}));

const INITIAL_BASE_TIME_MS = 1_796_480_000_000;

function createDefaultRewardConfigs(): StoredRewardItemConfig[] {
  return [
    {
      rewardId: 'rew-kodee',
      name: 'Kodee Plush',
      tier: 'gold',
      initialStock: 12,
      claimedBeforeWindow: 0,
      claimedInCurrentWindow: 1,
      thresholdDescription: 'Top eligible score in each time window',
      enabled: true,
    },
    {
      rewardId: 'rew-sticker',
      name: 'JetBrains Sticker Pack',
      tier: 'silver',
      initialStock: 120,
      claimedBeforeWindow: 0,
      claimedInCurrentWindow: 2,
      thresholdDescription: 'Complete any Solo round before deadline',
      enabled: true,
    },
  ];
}

function parseOfflinePayload(rawPayload: string, fallbackEventId: string): {
  valid: boolean;
  sessionId: string;
  eventId: string;
  playerName: string;
  difficulty: DifficultyLevel;
  elapsedMs: number;
  strikes: number;
  errors: string[];
} {
  try {
    const parsed = JSON.parse(rawPayload) as Record<string, unknown>;
    const sessionId = typeof parsed.sessionId === 'string' && parsed.sessionId.trim() ? parsed.sessionId.trim() : '';
    const eventId = typeof parsed.eventId === 'string' && parsed.eventId.trim() ? parsed.eventId.trim() : fallbackEventId;
    const playerName = typeof parsed.playerName === 'string' && parsed.playerName.trim() ? parsed.playerName.trim() : 'Offline Player';
    const rawDifficulty = parsed.difficulty;
    const difficulty: DifficultyLevel =
      rawDifficulty === 'easy' || rawDifficulty === 'normal' || rawDifficulty === 'hard' ? rawDifficulty : 'normal';
    const elapsedMs = typeof parsed.elapsedMs === 'number' && Number.isFinite(parsed.elapsedMs) && parsed.elapsedMs > 0
      ? Math.round(parsed.elapsedMs)
      : -1;
    const strikes = typeof parsed.strikes === 'number' && Number.isInteger(parsed.strikes) && parsed.strikes >= 0
      ? parsed.strikes
      : -1;

    const errors: string[] = [];
    if (!sessionId) {
      errors.push('Missing sessionId');
    }
    if (elapsedMs < 0) {
      errors.push('Invalid elapsedMs');
    }
    if (strikes < 0) {
      errors.push('Invalid strikes');
    }

    return {
      valid: errors.length === 0,
      sessionId: sessionId || `invalid-${Date.now()}`,
      eventId,
      playerName,
      difficulty,
      elapsedMs: Math.max(0, elapsedMs),
      strikes: Math.max(0, strikes),
      errors,
    };
  } catch {
    return {
      valid: false,
      sessionId: `malformed-${Date.now()}`,
      eventId: fallbackEventId,
      playerName: 'Unknown',
      difficulty: 'normal',
      elapsedMs: 0,
      strikes: 0,
      errors: ['Malformed JSON payload'],
    };
  }
}

function projectRewardItem(
  config: StoredRewardItemConfig,
  totalWindows: number,
  currentWindowIndex: number,
): RewardItem {
  const status = calculateRewardWindowStatus({
    initialStock: config.initialStock,
    totalWindows,
    currentWindowIndex,
    claimedBeforeWindow: config.claimedBeforeWindow,
    claimedInCurrentWindow: config.claimedInCurrentWindow,
    enabled: config.enabled,
  });

  return {
    rewardId: config.rewardId,
    name: config.name,
    tier: config.tier,
    initialStock: config.initialStock,
    remainingStock: status.remainingStock,
    currentWindowQuota: status.currentWindowQuota,
    carryoverFromPrevious: status.carryoverFromPrevious,
    currentWindowRemaining: status.currentWindowRemaining,
    availability: status.availability,
    thresholdDescription: config.thresholdDescription,
    enabled: config.enabled,
  };
}

export function createMockBoothAdapter(options: MockBoothOptions = {}): BoothAdapter {
  const nowMs = options.nowMs ?? (() => Date.now());
  const connectionState: ConnectionState = options.connectionState ?? 'live';
  const adminPassword = options.adminPassword ?? MOCK_ADMIN_PASSWORD;
  const storageKey = options.storageKey ?? DEFAULT_MOCK_TOKEN_STORAGE_KEY;
  const persistAuthInBrowser =
    options.nowMs === undefined && options.initialAuthenticated === undefined;

  let authExpiresAtMs: number | null = options.initialAuthenticated
    ? nowMs() + TOKEN_TTL_MS
    : persistAuthInBrowser
      ? readStoredAdminToken(storageKey)?.expiresAtMs ?? null
      : null;
  let failedLoginCount = 0;
  let firstFailedLoginAtMs: number | null = null;

  let eventCounter = 1;
  let sessionCounter = 104;
  let importCounter = 2;

  const initialEventId = 'evt-hackathon-2026';
  let currentEventId = initialEventId;

  let events: StoredEventRecord[] = [
    {
      summary: {
        eventId: initialEventId,
        eventName: 'CodeOrXplode',
        status: 'active',
        createdAtMs: INITIAL_BASE_TIME_MS,
      },
      settings: {
        eventId: initialEventId,
        eventName: 'CodeOrXplode',
        durationMs: 180_000,
        difficulty: 'normal',
        activeModuleTypes: [...GAME_MODULE_IDS],
        moduleCount: DEFAULT_MODULE_COUNT_BY_DIFFICULTY.normal,
        maxStrikes: 3,
        strikePenaltyMs: DEFAULT_STRIKE_PENALTY_MS,
        acceptingSessions: true,
      },
      rewardEventStartAtMs: INITIAL_BASE_TIME_MS,
      rewardEventDurationMs: 24 * 60 * 60 * 1000,
      rewardTotalWindows: 6,
      rewardCurrentWindowIndex: 0,
      rewardItems: createDefaultRewardConfigs(),
    },
  ];

  let activeSessions: SpectatorSessionSummary[] = [
    {
      sessionId: 'sess-103',
      eventId: initialEventId,
      playerName: 'Ada',
      mode: 'solo',
      difficulty: 'normal',
      status: 'playing',
      startedAtMs: nowMs() - 42_000,
      deadlineAtMs: nowMs() + 138_000,
      solvedModules: 2,
      totalModules: 4,
      strikes: 1,
      maxStrikes: 3,
      revision: 6,
    },
  ];

  let featuredSessionId: string | null = 'sess-103';

  const recentModuleEvents: SpectatorModuleEvent[] = [
    {
      eventId: 'mevt-1',
      sessionId: 'sess-103',
      instanceId: 'mod-1',
      moduleType: 'function-shooter',
      summary: 'Ada hit the JetBrains target on Function Shooter (0.5x + 1)',
      outcome: 'solved',
      timestampMs: nowMs() - 12_000,
      publicShot: {
        moduleType: 'function-shooter',
        functionType: 'linear',
        params: { k: 0.5, n: 1 },
        targetX: 8,
        targetY: 5,
        hit: true,
      },
    },
    {
      eventId: 'mevt-2',
      sessionId: 'sess-103',
      instanceId: 'mod-2',
      moduleType: 'product-pool',
      summary: 'Ada missed a shot on Product Pool',
      outcome: 'miss',
      timestampMs: nowMs() - 24_000,
    },
  ];

  const results: StoredResult[] = [
    {
      resultId: 'res-101',
      sessionId: 'sess-101',
      eventId: initialEventId,
      participantId: 'part-linus',
      playerName: 'Linus',
      mode: 'solo',
      difficulty: 'normal',
      outcome: 'solved',
      solvedModules: 4,
      totalModules: 4,
      elapsedMs: 92_400,
      strikes: 0,
      penaltyMs: 0,
      scoreMs: 92_400,
      source: 'online',
      completedAtMs: INITIAL_BASE_TIME_MS + 10_000,
    },
    {
      resultId: 'res-102',
      sessionId: 'sess-102',
      eventId: initialEventId,
      participantId: 'part-grace',
      playerName: 'Grace',
      mode: 'solo',
      difficulty: 'normal',
      outcome: 'solved',
      solvedModules: 4,
      totalModules: 4,
      elapsedMs: 77_400,
      strikes: 1,
      penaltyMs: DEFAULT_STRIKE_PENALTY_MS,
      scoreMs: 92_400,
      source: 'online',
      completedAtMs: INITIAL_BASE_TIME_MS + 20_000,
    },
    {
      resultId: 'res-104',
      sessionId: 'sess-104',
      eventId: initialEventId,
      participantId: 'part-margaret',
      playerName: 'Margaret',
      mode: 'solo',
      difficulty: 'normal',
      outcome: 'solved',
      solvedModules: 4,
      totalModules: 4,
      elapsedMs: 99_200,
      strikes: 1,
      penaltyMs: DEFAULT_STRIKE_PENALTY_MS,
      scoreMs: 114_200,
      source: 'online',
      completedAtMs: INITIAL_BASE_TIME_MS + 25_000,
    },
    {
      resultId: 'res-100',
      sessionId: 'sess-100',
      eventId: initialEventId,
      participantId: 'part-linus',
      playerName: 'Linus',
      mode: 'solo',
      difficulty: 'normal',
      outcome: 'failed',
      solvedModules: 2,
      totalModules: 4,
      elapsedMs: 180_000,
      strikes: 3,
      penaltyMs: 45_000,
      scoreMs: 225_000,
      source: 'online',
      completedAtMs: INITIAL_BASE_TIME_MS,
    },
  ];

  let claims: RewardClaim[] = [
    {
      claimId: 'claim-1',
      claimCode: 'KODE-7F3A',
      eventId: initialEventId,
      participantId: 'part-linus',
      playerName: 'Linus',
      sessionId: 'sess-101',
      rewardId: 'rew-kodee',
      rewardName: 'Kodee Plush',
      tier: 'gold',
      status: 'pending',
      createdAtMs: INITIAL_BASE_TIME_MS + 11_000,
    },
    {
      claimId: 'claim-2',
      claimCode: 'STKR-9B2C',
      eventId: initialEventId,
      participantId: 'part-grace',
      playerName: 'Grace',
      sessionId: 'sess-102',
      rewardId: 'rew-sticker',
      rewardName: 'JetBrains Sticker Pack',
      tier: 'silver',
      status: 'eligible',
      createdAtMs: INITIAL_BASE_TIME_MS + 21_000,
    },
  ];

  let offlineImports: OfflineResultImport[] = [
    {
      importId: 'imp-1',
      sessionId: 'sess-offline-901',
      eventId: initialEventId,
      playerName: 'Alan',
      mode: 'solo',
      difficulty: 'normal',
      claimedElapsedMs: 105_000,
      claimedStrikes: 1,
      claimedScoreMs: 120_000,
      replayedValid: true,
      validationErrors: [],
      status: 'pending',
      submittedAtMs: INITIAL_BASE_TIME_MS + 30_000,
    },
  ];

  const listeners = new Map<SpectatorListener, string | undefined>();

  function getCurrentEvent(): StoredEventRecord {
    const found = events.find((record) => record.summary.eventId === currentEventId);
    if (!found) {
      throw new Error(`Active event not found: ${currentEventId}`);
    }
    return found;
  }

  function getEventOrThrow(eventId?: string): StoredEventRecord {
    if (!eventId) {
      return getCurrentEvent();
    }
    const found = events.find((record) => record.summary.eventId === eventId);
    if (!found) {
      throw new Error(`Event not found: ${eventId}`);
    }
    return found;
  }

  function updateCurrentEvent(updater: (record: StoredEventRecord) => StoredEventRecord): StoredEventRecord {
    const updatedRecord = updater(getCurrentEvent());
    events = events.map((record) =>
      record.summary.eventId === updatedRecord.summary.eventId ? updatedRecord : record,
    );
    return updatedRecord;
  }

  function buildRewardInventory(record: StoredEventRecord): RewardInventorySummary {
    const windowDurationMs = Math.round(record.rewardEventDurationMs / record.rewardTotalWindows);
    return {
      eventId: record.summary.eventId,
      windows: {
        eventStartAtMs: record.rewardEventStartAtMs,
        eventDurationMs: record.rewardEventDurationMs,
        windowDurationMs,
        currentWindowIndex: record.rewardCurrentWindowIndex,
        totalWindows: record.rewardTotalWindows,
      },
      items: record.rewardItems.map((item) =>
        projectRewardItem(item, record.rewardTotalWindows, record.rewardCurrentWindowIndex),
      ),
    };
  }

  function buildLeaderboard(query: LeaderboardQuery = {}): LeaderboardEntry[] {
    const targetEventId = query.eventId ?? currentEventId;
    const projected: LeaderboardEntry[] = results
      .filter(
        (row) =>
          row.eventId === targetEventId &&
          (query.difficulty === undefined || row.difficulty === query.difficulty),
      )
      .map((row) => ({
        resultId: row.resultId,
        sessionId: row.sessionId,
        eventId: row.eventId,
        playerName: row.playerName,
        mode: row.mode,
        difficulty: row.difficulty,
        outcome: row.outcome,
        solvedModules: row.solvedModules,
        totalModules: row.totalModules,
        elapsedMs: row.elapsedMs,
        strikes: row.strikes,
        penaltyMs: row.penaltyMs,
        scoreMs: row.scoreMs,
        source: row.source,
        completedAtMs: row.completedAtMs,
        rank: 0,
      }));

    const ranked = rankLeaderboardEntries(projected);
    return query.limit !== undefined ? ranked.slice(0, query.limit) : ranked;
  }

  function buildSpectatorSnapshot(requestedSessionId?: string, requestedEventId?: string): SpectatorSnapshot {
    const target = getEventOrThrow(requestedEventId);
    const eventSessions = activeSessions.filter((session) => session.eventId === target.summary.eventId);
    const selectedId =
      requestedSessionId ??
      (target.summary.eventId === currentEventId ? featuredSessionId : undefined);
    const featured =
      eventSessions.find((session) => session.sessionId === selectedId) ??
      eventSessions[0] ??
      null;
    const currentTop =
      buildLeaderboard({ eventId: target.summary.eventId, difficulty: target.settings.difficulty }).find(
        (entry) => entry.outcome === 'solved',
      ) ?? null;

    return {
      eventId: target.summary.eventId,
      eventName: target.settings.eventName,
      joinPath: buildEventPlayPath(target.summary.eventId),
      serverTimeMs: nowMs(),
      connectionState,
      featuredSessionId: featured?.sessionId ?? null,
      featuredSession: featured,
      activeSessions: [...eventSessions],
      recentModuleEvents: featured
        ? recentModuleEvents.filter((event) => event.sessionId === featured.sessionId)
        : [],
      topRecord: currentTop,
    };
  }

  function notifySpectators(): void {
    for (const [listener, listenerEventId] of listeners.entries()) {
      listener(buildSpectatorSnapshot(undefined, listenerEventId));
    }
  }

  function createEventRecord(eventName: string, templateSettings: DraftEventSettings): StoredEventRecord {
    const trimmedName = eventName.trim();
    const existingNames = events.map((record) => record.summary.eventName);
    const nameError = validateNewEventName(trimmedName, existingNames);
    if (nameError) {
      throw new Error(nameError);
    }

    eventCounter += 1;
    const nextEventId = `evt-hackathon-2026-${eventCounter}`;
    const createdAtMs = nowMs();

    return {
      summary: {
        eventId: nextEventId,
        eventName: trimmedName,
        status: 'active',
        createdAtMs,
      },
      settings: {
        ...templateSettings,
        eventId: nextEventId,
        eventName: trimmedName,
        activeModuleTypes: [...GAME_MODULE_IDS],
      },
      rewardEventStartAtMs: createdAtMs,
      rewardEventDurationMs: 24 * 60 * 60 * 1000,
      rewardTotalWindows: 6,
      rewardCurrentWindowIndex: 0,
      rewardItems: createDefaultRewardConfigs(),
    };
  }

  return {
    isMock: true,

    async getAuthState(): Promise<AdminAuthState> {
      if (persistAuthInBrowser) {
        authExpiresAtMs = readStoredAdminToken(storageKey)?.expiresAtMs ?? null;
      }
      const authenticated = authExpiresAtMs !== null && authExpiresAtMs > nowMs();
      if (!authenticated && authExpiresAtMs !== null) {
        authExpiresAtMs = null;
        if (persistAuthInBrowser) {
          clearStoredAdminToken(storageKey);
        }
      }
      return {
        authenticated,
        expiresAtMs: authExpiresAtMs,
        mockPasswordHint: adminPassword,
      };
    },

    async verifyAdminSession(): Promise<boolean> {
      const state = await this.getAuthState();
      return state.authenticated;
    },

    async loginAdmin(password): Promise<AdminLoginResult> {
      const now = nowMs();
      if (firstFailedLoginAtMs !== null && now - firstFailedLoginAtMs >= FAILED_LOGIN_WINDOW_MS) {
        failedLoginCount = 0;
        firstFailedLoginAtMs = null;
      }
      if (failedLoginCount >= MAX_FAILED_LOGINS && firstFailedLoginAtMs !== null) {
        const retryAfterMs = firstFailedLoginAtMs + FAILED_LOGIN_WINDOW_MS - now;
        return {
          ok: false,
          reason: 'rate-limited',
          retryAfterMs,
          message: `Too many failed attempts. Try again in ${Math.ceil(retryAfterMs / 1000)}s.`,
        };
      }

      if (password === adminPassword) {
        failedLoginCount = 0;
        firstFailedLoginAtMs = null;
        authExpiresAtMs = now + TOKEN_TTL_MS;
        const token = `mock-admin-token-${now}`;
        if (persistAuthInBrowser) {
          writeStoredAdminToken(storageKey, { token, expiresAtMs: authExpiresAtMs });
        }
        return {
          ok: true,
          token,
          expiresAtMs: authExpiresAtMs,
        };
      }

      if (firstFailedLoginAtMs === null) {
        firstFailedLoginAtMs = now;
      }
      failedLoginCount += 1;
      return {
        ok: false,
        reason: 'invalid',
        message: 'Invalid admin password',
      };
    },

    async logoutAdmin() {
      authExpiresAtMs = null;
      if (persistAuthInBrowser) {
        clearStoredAdminToken(storageKey);
      }
    },

    async listEvents() {
      return events.map((record) => ({ ...record.summary }));
    },

    async listPublicEvents() {
      return {
        events: events.map((record) => ({ ...record.summary })),
        currentEventId,
      };
    },

    async createEvent(eventName) {
      const current = getCurrentEvent();
      const created = createEventRecord(eventName, current.settings);
      events = [...events, created];
      currentEventId = created.summary.eventId;
      featuredSessionId = null;
      notifySpectators();
      return { ...created.settings, activeModuleTypes: [...created.settings.activeModuleTypes] };
    },

    async selectEvent(eventId) {
      const target = events.find((record) => record.summary.eventId === eventId);
      if (!target) {
        throw new Error(`Event not found: ${eventId}`);
      }
      currentEventId = target.summary.eventId;
      featuredSessionId =
        activeSessions.find((session) => session.eventId === currentEventId)?.sessionId ?? null;
      notifySpectators();
      return { ...target.settings, activeModuleTypes: [...target.settings.activeModuleTypes] };
    },

    async closeEvent(eventId) {
      const target = events.find((record) => record.summary.eventId === eventId);
      if (!target) {
        throw new Error(`Event not found: ${eventId}`);
      }
      const closedAtMs = nowMs();
      events = events.map((record) =>
        record.summary.eventId === eventId
          ? {
              ...record,
              summary: { ...record.summary, status: 'closed', closedAtMs },
              settings: { ...record.settings, acceptingSessions: false },
            }
          : record,
      );
      activeSessions = activeSessions.filter((session) => session.eventId !== eventId);

      if (currentEventId === eventId) {
        const nextActive = events.find((record) => record.summary.status === 'active');
        if (nextActive) {
          currentEventId = nextActive.summary.eventId;
        } else {
          const fallback = createEventRecord(
            `${target.settings.eventName} #${eventCounter + 1}`,
            target.settings,
          );
          events = [...events, fallback];
          currentEventId = fallback.summary.eventId;
        }
        featuredSessionId =
          activeSessions.find((session) => session.eventId === currentEventId)?.sessionId ?? null;
      }
      notifySpectators();
    },

    async getModuleCatalog() {
      return [...DEFAULT_CATALOG];
    },

    async getSettings(eventId?: string) {
      const target = getEventOrThrow(eventId);
      return { ...target.settings, activeModuleTypes: [...target.settings.activeModuleTypes] };
    },

    async updateSettings(patch) {
      const current = getCurrentEvent();
      const nextDifficulty = patch.difficulty ?? current.settings.difficulty;
      const nextModuleCount =
        patch.moduleCount ??
        (patch.difficulty !== undefined
          ? DEFAULT_MODULE_COUNT_BY_DIFFICULTY[nextDifficulty]
          : current.settings.moduleCount);

      const candidate: DraftEventSettings = {
        ...current.settings,
        ...patch,
        eventName: patch.eventName !== undefined ? patch.eventName.trim() : current.settings.eventName,
        difficulty: nextDifficulty,
        moduleCount: nextModuleCount,
        activeModuleTypes: patch.activeModuleTypes
          ? [...patch.activeModuleTypes]
          : current.settings.activeModuleTypes,
      };

      const otherNames = events
        .filter((record) => record.summary.eventId !== current.summary.eventId)
        .map((record) => record.summary.eventName);
      const validationErrors = validateEventSettings(candidate, otherNames);
      const firstError = Object.values(validationErrors)[0];
      if (firstError) {
        throw new Error(firstError);
      }

      const updated = updateCurrentEvent((record) => ({
        ...record,
        summary: { ...record.summary, eventName: candidate.eventName },
        settings: candidate,
      }));
      notifySpectators();
      return { ...updated.settings, activeModuleTypes: [...updated.settings.activeModuleTypes] };
    },

    async startRound(playerName = 'Guest') {
      const current = getCurrentEvent();
      sessionCounter += 1;
      const startedAtMs = nowMs();
      const created: SpectatorSessionSummary = {
        sessionId: `sess-${sessionCounter}`,
        eventId: current.summary.eventId,
        playerName: playerName.trim() || 'Guest',
        mode: 'solo',
        difficulty: current.settings.difficulty,
        status: 'playing',
        startedAtMs,
        deadlineAtMs: startedAtMs + current.settings.durationMs,
        solvedModules: 0,
        totalModules: current.settings.moduleCount,
        strikes: 0,
        maxStrikes: current.settings.maxStrikes,
        revision: 1,
      };
      activeSessions = [created, ...activeSessions];
      featuredSessionId = created.sessionId;
      notifySpectators();
      return created;
    },

    async resetSession(sessionId) {
      activeSessions = activeSessions.filter((session) => session.sessionId !== sessionId);
      if (featuredSessionId === sessionId) {
        featuredSessionId =
          activeSessions.find((session) => session.eventId === currentEventId)?.sessionId ?? null;
      }
      notifySpectators();
    },

    async resetSpectator() {
      featuredSessionId = null;
      activeSessions = activeSessions.filter((session) => session.eventId !== currentEventId);
      notifySpectators();
    },

    async resetEvent(newEventName) {
      const current = getCurrentEvent();
      const targetName = newEventName?.trim() || `${current.settings.eventName} #${eventCounter + 1}`;
      const created = createEventRecord(targetName, current.settings);
      const closedAtMs = nowMs();

      events = [
        ...events.map((record) =>
          record.summary.eventId === current.summary.eventId
            ? {
                ...record,
                summary: { ...record.summary, status: 'closed' as const, closedAtMs },
                settings: { ...record.settings, acceptingSessions: false },
              }
            : record,
        ),
        created,
      ];
      activeSessions = activeSessions.filter((session) => session.eventId !== current.summary.eventId);
      currentEventId = created.summary.eventId;
      featuredSessionId = null;
      notifySpectators();
      return { ...created.settings, activeModuleTypes: [...created.settings.activeModuleTypes] };
    },

    async selectFeaturedSession(sessionId) {
      featuredSessionId = sessionId;
      notifySpectators();
    },

    async getRewardInventory() {
      return buildRewardInventory(getCurrentEvent());
    },

    async createReward(input: NewRewardInput) {
      const name = input.name.trim();
      if (!name) {
        throw new Error('Reward name is required');
      }
      if (!Number.isInteger(input.initialStock) || input.initialStock < 0) {
        throw new Error('Initial stock must be a non-negative integer');
      }
      const nextItem: StoredRewardItemConfig = {
        rewardId: `rew-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        name,
        tier: input.tier.trim() || 'standard',
        initialStock: input.initialStock,
        claimedBeforeWindow: 0,
        claimedInCurrentWindow: 0,
        thresholdDescription: input.thresholdDescription.trim(),
        enabled: input.enabled ?? true,
      };
      const updated = updateCurrentEvent((record) => ({
        ...record,
        rewardItems: [...record.rewardItems, nextItem],
      }));
      return projectRewardItem(
        nextItem,
        updated.rewardTotalWindows,
        updated.rewardCurrentWindowIndex,
      );
    },

    async updateRewardConfig(update: RewardPolicyUpdate) {
      const validationErrors = validateRewardPolicyUpdate(update);
      const firstError = Object.values(validationErrors)[0];
      if (firstError) {
        throw new Error(firstError);
      }

      const updated = updateCurrentEvent((record) => {
        const nextItems = record.rewardItems.map((existing) => {
          const patch = update.items.find((item) => item.rewardId === existing.rewardId);
          if (!patch) {
            return existing;
          }
          const alreadyClaimed = existing.claimedBeforeWindow + existing.claimedInCurrentWindow;
          if (patch.initialStock < alreadyClaimed) {
            throw new Error(
              `Initial stock for ${existing.name} cannot be less than already claimed (${alreadyClaimed})`,
            );
          }
          return {
            ...existing,
            initialStock: patch.initialStock,
            thresholdDescription: patch.thresholdDescription.trim(),
            enabled: patch.enabled,
          };
        });

        const nextWindowIndex = Math.min(record.rewardCurrentWindowIndex, update.totalWindows - 1);

        return {
          ...record,
          rewardEventDurationMs: update.eventDurationMs,
          rewardTotalWindows: update.totalWindows,
          rewardCurrentWindowIndex: Math.max(0, nextWindowIndex),
          rewardItems: nextItems,
        };
      });

      return buildRewardInventory(updated);
    },

    async getRewardClaims() {
      const current = getCurrentEvent();
      const inventory = buildRewardInventory(current);

      return claims
        .filter((claim) => claim.eventId === current.summary.eventId)
        .map((claim) => {
          if (claim.status === 'claimed') {
            return { ...claim };
          }
          const item = inventory.items.find((candidate) => candidate.rewardId === claim.rewardId);
          if (!item || item.availability === 'unavailable') {
            return { ...claim, status: 'unavailable' as const };
          }
          return { ...claim };
        });
    },

    async confirmRewardClaim(claimId) {
      const target = claims.find((claim) => claim.claimId === claimId);
      if (!target) {
        throw new Error(`Claim not found: ${claimId}`);
      }
      if (target.status === 'claimed') {
        throw new Error('Claim has already been handed over');
      }
      if (target.status === 'unavailable') {
        throw new Error('Reward is unavailable in the current window');
      }

      const alreadyClaimedByParticipant = claims.some(
        (claim) =>
          claim.eventId === target.eventId &&
          claim.participantId === target.participantId &&
          claim.status === 'claimed',
      );
      if (alreadyClaimedByParticipant) {
        throw new Error('Participant already claimed a physical reward in this event');
      }

      const eventRecord = events.find((record) => record.summary.eventId === target.eventId);
      if (!eventRecord) {
        throw new Error(`Event not found: ${target.eventId}`);
      }

      const rewardConfig = eventRecord.rewardItems.find((item) => item.rewardId === target.rewardId);
      if (!rewardConfig) {
        throw new Error(`Reward not found: ${target.rewardId}`);
      }

      const projected = projectRewardItem(
        rewardConfig,
        eventRecord.rewardTotalWindows,
        eventRecord.rewardCurrentWindowIndex,
      );
      if (projected.availability === 'unavailable') {
        throw new Error('Reward stock exhausted for the current window');
      }

      events = events.map((record) =>
        record.summary.eventId === eventRecord.summary.eventId
          ? {
              ...record,
              rewardItems: record.rewardItems.map((item) =>
                item.rewardId === target.rewardId
                  ? { ...item, claimedInCurrentWindow: item.claimedInCurrentWindow + 1 }
                  : item,
              ),
            }
          : record,
      );

      const updated: RewardClaim = {
        ...target,
        status: 'claimed',
        claimedAtMs: nowMs(),
      };
      claims = claims.map((claim) => (claim.claimId === claimId ? updated : claim));
      return updated;
    },

    async getLeaderboard(query) {
      return buildLeaderboard(query);
    },

    async getOfflineResults() {
      return offlineImports
        .filter((entry) => entry.eventId === currentEventId)
        .map((entry) => ({ ...entry }));
    },

    async importOfflineResult(rawPayload) {
      const current = getCurrentEvent();
      const parsed = parseOfflinePayload(rawPayload, current.summary.eventId);
      const isDuplicate =
        offlineImports.some((entry) => entry.sessionId === parsed.sessionId) ||
        results.some((entry) => entry.sessionId === parsed.sessionId);

      if (isDuplicate) {
        return {
          importId: `dup-${parsed.sessionId}`,
          sessionId: parsed.sessionId,
          eventId: parsed.eventId,
          playerName: parsed.playerName,
          mode: 'solo',
          difficulty: parsed.difficulty,
          claimedElapsedMs: parsed.elapsedMs,
          claimedStrikes: parsed.strikes,
          claimedScoreMs: parsed.elapsedMs + parsed.strikes * current.settings.strikePenaltyMs,
          replayedValid: false,
          validationErrors: ['Session result already imported'],
          status: 'duplicate',
          submittedAtMs: nowMs(),
        };
      }

      importCounter += 1;
      const entry: OfflineResultImport = {
        importId: `imp-${importCounter}`,
        sessionId: parsed.sessionId,
        eventId: parsed.eventId,
        playerName: parsed.playerName,
        mode: 'solo',
        difficulty: parsed.difficulty,
        claimedElapsedMs: parsed.elapsedMs,
        claimedStrikes: parsed.strikes,
        claimedScoreMs: parsed.elapsedMs + parsed.strikes * current.settings.strikePenaltyMs,
        replayedValid: parsed.valid,
        validationErrors: parsed.errors,
        status: parsed.valid ? 'pending' : 'rejected',
        reason: parsed.valid ? undefined : parsed.errors.join('; '),
        submittedAtMs: nowMs(),
      };
      offlineImports = [entry, ...offlineImports];
      return entry;
    },

    async approveOfflineResult(importId) {
      const target = offlineImports.find((entry) => entry.importId === importId);
      if (!target) {
        throw new Error(`Offline import not found: ${importId}`);
      }
      if (target.status !== 'pending') {
        throw new Error(`Only pending imports can be approved (current: ${target.status})`);
      }

      const current = getCurrentEvent();
      const reviewedAtMs = nowMs();
      const updated: OfflineResultImport = {
        ...target,
        status: 'approved',
        reviewedAtMs,
      };
      offlineImports = offlineImports.map((entry) => (entry.importId === importId ? updated : entry));

      if (!results.some((row) => row.sessionId === target.sessionId)) {
        const expectedModules = DEFAULT_MODULE_COUNT_BY_DIFFICULTY[target.difficulty];
        results.push({
          resultId: `res-${target.sessionId}`,
          sessionId: target.sessionId,
          eventId: target.eventId,
          participantId: `offline-${target.sessionId}`,
          playerName: target.playerName,
          mode: target.mode,
          difficulty: target.difficulty,
          outcome: 'solved',
          solvedModules: expectedModules,
          totalModules: expectedModules,
          elapsedMs: target.claimedElapsedMs,
          strikes: target.claimedStrikes,
          penaltyMs: target.claimedStrikes * current.settings.strikePenaltyMs,
          scoreMs: target.claimedScoreMs,
          source: 'offline-qr',
          completedAtMs: reviewedAtMs,
        });
      }

      notifySpectators();
      return updated;
    },

    async importSessionResult(rawPayload) {
      if (!rawPayload.trim().startsWith('cxo')) {
        throw new Error('This is not a CodeOrXplode round result code');
      }
      return {
        sessionId: 'mock-session',
        playerName: 'Mock player',
        status: 'solved',
        strikes: 0,
        scoreMs: 60_000,
        solvedCount: 3,
        totalCount: 3,
      };
    },

    async rejectOfflineResult(importId, reason) {
      const target = offlineImports.find((entry) => entry.importId === importId);
      if (!target) {
        throw new Error(`Offline import not found: ${importId}`);
      }
      const updated: OfflineResultImport = {
        ...target,
        status: 'rejected',
        reason: reason.trim() || 'Rejected by admin',
        reviewedAtMs: nowMs(),
      };
      offlineImports = offlineImports.map((entry) => (entry.importId === importId ? updated : entry));
      return updated;
    },

    async getEventStats(eventId?: string): Promise<EventStats> {
      const target = getEventOrThrow(eventId);
      const eventResults = results.filter((row) => row.eventId === target.summary.eventId);
      const solved = eventResults.filter((row) => row.outcome === 'solved');
      const failed = eventResults.filter((row) => row.outcome === 'failed');
      const participantCounts = new Map<string, number>();
      for (const row of eventResults) {
        participantCounts.set(row.participantId, (participantCounts.get(row.participantId) ?? 0) + 1);
      }
      const repeatPlays = [...participantCounts.values()].reduce(
        (sum, count) => sum + Math.max(0, count - 1),
        0,
      );
      const averageCompletionMs =
        solved.length > 0
          ? Math.round(solved.reduce((sum, row) => sum + row.elapsedMs, 0) / solved.length)
          : null;
      const inventory = buildRewardInventory(target);

      return {
        eventId: target.summary.eventId,
        totalRounds: eventResults.length,
        solvedRounds: solved.length,
        failedRounds: failed.length,
        successRate: eventResults.length > 0 ? solved.length / eventResults.length : 0,
        averageCompletionMs,
        uniqueParticipants: participantCounts.size,
        repeatPlays,
        stockSummary: inventory.items.map((item) => ({
          rewardId: item.rewardId,
          name: item.name,
          initialStock: item.initialStock,
          remainingStock: item.remainingStock,
        })),
      };
    },

    async exportStatsCsv() {
      const header = 'sessionId,eventId,playerName,mode,difficulty,outcome,elapsedMs,strikes,scoreMs,source';
      const rows = results
        .filter((row) => row.eventId === currentEventId)
        .map((row) =>
          [
            row.sessionId,
            row.eventId,
            row.playerName,
            row.mode,
            row.difficulty,
            row.outcome,
            row.elapsedMs,
            row.strikes,
            row.scoreMs,
            row.source,
          ].join(','),
        );
      return [header, ...rows].join('\n');
    },

    async getSpectatorSnapshot(sessionId, eventId) {
      return buildSpectatorSnapshot(sessionId, eventId);
    },

    subscribeSpectator(listener, eventId) {
      listeners.set(listener, eventId);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
