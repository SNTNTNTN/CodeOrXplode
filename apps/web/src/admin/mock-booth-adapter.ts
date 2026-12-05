import {
  DEFAULT_MODULE_COUNT_BY_DIFFICULTY,
  DEFAULT_STRIKE_PENALTY_MS,
  type BoothAdapter,
  type ConnectionState,
  type DifficultyLevel,
  type DraftEventSettings,
  type EventStats,
  type LeaderboardEntry,
  type LeaderboardQuery,
  type ModuleCatalogEntry,
  type OfflineResultImport,
  type RewardClaim,
  type RewardInventorySummary,
  type RewardItem,
  type SpectatorListener,
  type SpectatorModuleEvent,
  type SpectatorSessionSummary,
  type SpectatorSnapshot,
} from './booth-contract';

interface StoredResult {
  readonly resultId: string;
  readonly sessionId: string;
  readonly eventId: string;
  readonly participantId: string;
  readonly playerName: string;
  readonly mode: 'solo';
  readonly difficulty: DifficultyLevel;
  readonly outcome: 'solved' | 'failed';
  readonly elapsedMs: number;
  readonly strikes: number;
  readonly penaltyMs: number;
  readonly scoreMs: number;
  readonly source: 'online' | 'offline-qr';
  readonly completedAtMs: number;
}

interface MockBoothOptions {
  readonly nowMs?: () => number;
  readonly connectionState?: ConnectionState;
}

const DEFAULT_CATALOG: readonly ModuleCatalogEntry[] = [
  { moduleType: 'function-shooter', label: 'Function Shooter (WIP)', productionReady: true },
  { moduleType: 'product-pool', label: 'Product Pool (WIP)', productionReady: true },
  { moduleType: 'test-module', label: 'Test Module (Dev Only)', productionReady: false },
];

const INITIAL_BASE_TIME_MS = 1_796_480_000_000;

function compareResults(a: StoredResult, b: StoredResult): number {
  if (a.scoreMs !== b.scoreMs) {
    return a.scoreMs - b.scoreMs;
  }
  if (a.strikes !== b.strikes) {
    return a.strikes - b.strikes;
  }
  if (a.completedAtMs !== b.completedAtMs) {
    return a.completedAtMs - b.completedAtMs;
  }
  return a.sessionId.localeCompare(b.sessionId);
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

export function createMockBoothAdapter(options: MockBoothOptions = {}): BoothAdapter {
  const nowMs = options.nowMs ?? (() => Date.now());
  const connectionState: ConnectionState = options.connectionState ?? 'live';

  let eventCounter = 1;
  let sessionCounter = 104;
  let importCounter = 2;

  let settings: DraftEventSettings = {
    eventId: 'evt-hackathon-2026',
    eventName: 'JetBrains BoothBait Demo',
    durationMs: 180_000,
    difficulty: 'normal',
    activeModuleTypes: ['function-shooter', 'product-pool'],
    moduleCount: DEFAULT_MODULE_COUNT_BY_DIFFICULTY.normal,
    maxStrikes: 3,
    strikePenaltyMs: DEFAULT_STRIKE_PENALTY_MS,
    acceptingSessions: true,
  };

  let activeSessions: SpectatorSessionSummary[] = [
    {
      sessionId: 'sess-103',
      eventId: settings.eventId,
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
      summary: 'Ada solved Function Shooter',
      outcome: 'solved',
      timestampMs: nowMs() - 28_000,
    },
    {
      eventId: 'mevt-2',
      sessionId: 'sess-103',
      instanceId: 'mod-2',
      moduleType: 'product-pool',
      summary: 'Ada missed a shot on Product Pool',
      outcome: 'miss',
      timestampMs: nowMs() - 15_000,
    },
  ];

  const results: StoredResult[] = [
    {
      resultId: 'res-101',
      sessionId: 'sess-101',
      eventId: settings.eventId,
      participantId: 'part-linus',
      playerName: 'Linus',
      mode: 'solo',
      difficulty: 'normal',
      outcome: 'solved',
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
      eventId: settings.eventId,
      participantId: 'part-grace',
      playerName: 'Grace',
      mode: 'solo',
      difficulty: 'normal',
      outcome: 'solved',
      elapsedMs: 77_400,
      strikes: 1,
      penaltyMs: DEFAULT_STRIKE_PENALTY_MS,
      scoreMs: 92_400,
      source: 'online',
      completedAtMs: INITIAL_BASE_TIME_MS + 20_000,
    },
    {
      resultId: 'res-100',
      sessionId: 'sess-100',
      eventId: settings.eventId,
      participantId: 'part-linus',
      playerName: 'Linus',
      mode: 'solo',
      difficulty: 'normal',
      outcome: 'failed',
      elapsedMs: 180_000,
      strikes: 3,
      penaltyMs: 45_000,
      scoreMs: 225_000,
      source: 'online',
      completedAtMs: INITIAL_BASE_TIME_MS,
    },
  ];

  let rewardItems: RewardItem[] = [
    {
      rewardId: 'rew-kodee',
      name: 'Kodee Plush',
      tier: 'gold',
      initialStock: 12,
      remainingStock: 11,
      currentWindowQuota: 2,
      currentWindowRemaining: 1,
      thresholdDescription: 'Top eligible score in each 4h window',
      enabled: true,
    },
    {
      rewardId: 'rew-sticker',
      name: 'JetBrains Sticker Pack',
      tier: 'silver',
      initialStock: 120,
      remainingStock: 118,
      currentWindowQuota: 20,
      currentWindowRemaining: 18,
      thresholdDescription: 'Complete any Solo round before deadline',
      enabled: true,
    },
  ];

  let claims: RewardClaim[] = [
    {
      claimId: 'claim-1',
      claimCode: 'KODE-7F3A',
      eventId: settings.eventId,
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
      eventId: settings.eventId,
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
      eventId: settings.eventId,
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

  const listeners = new Set<SpectatorListener>();

  function buildLeaderboard(query: LeaderboardQuery = {}): LeaderboardEntry[] {
    const targetEventId = query.eventId ?? settings.eventId;
    const eligible = results
      .filter(
        (row) =>
          row.eventId === targetEventId &&
          row.outcome === 'solved' &&
          (query.difficulty === undefined || row.difficulty === query.difficulty),
      )
      .sort(compareResults);

    const limited = query.limit !== undefined ? eligible.slice(0, query.limit) : eligible;

    return limited.map((row, index) => ({
      resultId: row.resultId,
      sessionId: row.sessionId,
      eventId: row.eventId,
      playerName: row.playerName,
      mode: row.mode,
      difficulty: row.difficulty,
      elapsedMs: row.elapsedMs,
      strikes: row.strikes,
      penaltyMs: row.penaltyMs,
      scoreMs: row.scoreMs,
      source: row.source,
      completedAtMs: row.completedAtMs,
      rank: index + 1,
    }));
  }

  function buildSpectatorSnapshot(requestedSessionId?: string): SpectatorSnapshot {
    const selectedId = requestedSessionId ?? featuredSessionId;
    const featured =
      activeSessions.find((session) => session.sessionId === selectedId) ??
      activeSessions[0] ??
      null;
    const currentTop = buildLeaderboard({ difficulty: settings.difficulty, limit: 1 })[0] ?? null;

    return {
      eventId: settings.eventId,
      eventName: settings.eventName,
      joinPath: '/play',
      serverTimeMs: nowMs(),
      connectionState,
      featuredSessionId: featured?.sessionId ?? null,
      featuredSession: featured,
      activeSessions: [...activeSessions],
      recentModuleEvents: featured
        ? recentModuleEvents.filter((event) => event.sessionId === featured.sessionId)
        : [],
      topRecord: currentTop,
    };
  }

  function notifySpectators(): void {
    const snapshot = buildSpectatorSnapshot();
    for (const listener of listeners) {
      listener(snapshot);
    }
  }

  return {
    isMock: true,

    async getModuleCatalog() {
      return [...DEFAULT_CATALOG];
    },

    async getSettings() {
      return { ...settings, activeModuleTypes: [...settings.activeModuleTypes] };
    },

    async updateSettings(patch) {
      const nextDifficulty = patch.difficulty ?? settings.difficulty;
      const nextModuleCount =
        patch.moduleCount ??
        (patch.difficulty !== undefined ? DEFAULT_MODULE_COUNT_BY_DIFFICULTY[nextDifficulty] : settings.moduleCount);

      settings = {
        ...settings,
        ...patch,
        difficulty: nextDifficulty,
        moduleCount: nextModuleCount,
        activeModuleTypes: patch.activeModuleTypes ? [...patch.activeModuleTypes] : settings.activeModuleTypes,
      };
      notifySpectators();
      return { ...settings, activeModuleTypes: [...settings.activeModuleTypes] };
    },

    async startRound(playerName = 'Guest') {
      sessionCounter += 1;
      const startedAtMs = nowMs();
      const created: SpectatorSessionSummary = {
        sessionId: `sess-${sessionCounter}`,
        eventId: settings.eventId,
        playerName: playerName.trim() || 'Guest',
        mode: 'solo',
        difficulty: settings.difficulty,
        status: 'playing',
        startedAtMs,
        deadlineAtMs: startedAtMs + settings.durationMs,
        solvedModules: 0,
        totalModules: settings.moduleCount,
        strikes: 0,
        maxStrikes: settings.maxStrikes,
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
        featuredSessionId = activeSessions[0]?.sessionId ?? null;
      }
      notifySpectators();
    },

    async resetSpectator() {
      featuredSessionId = null;
      activeSessions = [];
      notifySpectators();
    },

    async resetEvent(newEventName) {
      eventCounter += 1;
      settings = {
        ...settings,
        eventId: `evt-hackathon-2026-${eventCounter}`,
        eventName: newEventName?.trim() || `${settings.eventName} #${eventCounter}`,
      };
      activeSessions = [];
      featuredSessionId = null;
      notifySpectators();
      return { ...settings, activeModuleTypes: [...settings.activeModuleTypes] };
    },

    async selectFeaturedSession(sessionId) {
      featuredSessionId = sessionId;
      notifySpectators();
    },

    async getRewardInventory(): Promise<RewardInventorySummary> {
      return {
        eventId: settings.eventId,
        windows: {
          eventStartAtMs: INITIAL_BASE_TIME_MS,
          eventDurationMs: 24 * 60 * 60 * 1000,
          windowDurationMs: 4 * 60 * 60 * 1000,
          currentWindowIndex: 0,
          totalWindows: 6,
        },
        items: rewardItems.map((item) => ({ ...item })),
      };
    },

    async getRewardClaims() {
      return claims
        .filter((claim) => claim.eventId === settings.eventId)
        .map((claim) => ({ ...claim }));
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

      const reward = rewardItems.find((item) => item.rewardId === target.rewardId);
      if (!reward || reward.remainingStock <= 0 || reward.currentWindowRemaining <= 0) {
        throw new Error('Reward stock exhausted for the current window');
      }

      rewardItems = rewardItems.map((item) =>
        item.rewardId === reward.rewardId
          ? {
              ...item,
              remainingStock: item.remainingStock - 1,
              currentWindowRemaining: item.currentWindowRemaining - 1,
            }
          : item,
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
      return offlineImports.map((entry) => ({ ...entry }));
    },

    async importOfflineResult(rawPayload) {
      const parsed = parseOfflinePayload(rawPayload, settings.eventId);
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
          claimedScoreMs: parsed.elapsedMs + parsed.strikes * settings.strikePenaltyMs,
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
        claimedScoreMs: parsed.elapsedMs + parsed.strikes * settings.strikePenaltyMs,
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

      const reviewedAtMs = nowMs();
      const updated: OfflineResultImport = {
        ...target,
        status: 'approved',
        reviewedAtMs,
      };
      offlineImports = offlineImports.map((entry) => (entry.importId === importId ? updated : entry));

      if (!results.some((row) => row.sessionId === target.sessionId)) {
        results.push({
          resultId: `res-${target.sessionId}`,
          sessionId: target.sessionId,
          eventId: target.eventId,
          participantId: `offline-${target.sessionId}`,
          playerName: target.playerName,
          mode: target.mode,
          difficulty: target.difficulty,
          outcome: 'solved',
          elapsedMs: target.claimedElapsedMs,
          strikes: target.claimedStrikes,
          penaltyMs: target.claimedStrikes * settings.strikePenaltyMs,
          scoreMs: target.claimedScoreMs,
          source: 'offline-qr',
          completedAtMs: reviewedAtMs,
        });
      }

      notifySpectators();
      return updated;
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

    async getEventStats(): Promise<EventStats> {
      const eventResults = results.filter((row) => row.eventId === settings.eventId);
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

      return {
        eventId: settings.eventId,
        totalRounds: eventResults.length,
        solvedRounds: solved.length,
        failedRounds: failed.length,
        successRate: eventResults.length > 0 ? solved.length / eventResults.length : 0,
        averageCompletionMs,
        uniqueParticipants: participantCounts.size,
        repeatPlays,
        stockSummary: rewardItems.map((item) => ({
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
        .filter((row) => row.eventId === settings.eventId)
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

    async getSpectatorSnapshot(sessionId) {
      return buildSpectatorSnapshot(sessionId);
    },

    subscribeSpectator(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

export const defaultBoothAdapter: BoothAdapter = createMockBoothAdapter();
