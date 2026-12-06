export type GameMode = 'solo';

export type DifficultyLevel = 'easy' | 'normal' | 'hard';

export type ModuleType = string;

export type SessionStatus = 'waiting' | 'playing' | 'solved' | 'failed';

export type ClaimStatus = 'eligible' | 'pending' | 'claimed' | 'unavailable';

export type RewardAvailability = 'available' | 'unavailable';

export type OfflineResultStatus = 'pending' | 'approved' | 'rejected' | 'duplicate';

export type ResultSource = 'online' | 'offline-qr';

export type ConnectionState = 'live' | 'stale' | 'offline';

export type EventStatus = 'active' | 'closed';

export const DEFAULT_STRIKE_PENALTY_MS = 15_000;

export const DEFAULT_MODULE_COUNT_BY_DIFFICULTY: Record<DifficultyLevel, number> = {
  easy: 3,
  normal: 4,
  hard: 5,
};

export interface AdminAuthState {
  readonly authenticated: boolean;
  readonly expiresAtMs: number | null;
  readonly mockPasswordHint?: string;
}

export type AdminLoginResult =
  | { readonly ok: true; readonly token: string; readonly expiresAtMs: number }
  | {
      readonly ok: false;
      readonly reason: 'disabled' | 'invalid' | 'rate-limited';
      readonly message: string;
      readonly retryAfterMs?: number;
    };

export interface EventSummary {
  readonly eventId: string;
  readonly eventName: string;
  readonly status: EventStatus;
  readonly createdAtMs: number;
  readonly closedAtMs?: number;
}

export interface ModuleCatalogEntry {
  readonly moduleType: ModuleType;
  readonly label: string;
  readonly productionReady: boolean;
}

export interface DraftEventSettings {
  readonly eventId: string;
  readonly eventName: string;
  readonly durationMs: number;
  readonly difficulty: DifficultyLevel;
  readonly activeModuleTypes: readonly ModuleType[];
  readonly moduleCount: number;
  readonly maxStrikes: number;
  readonly strikePenaltyMs: number;
  readonly acceptingSessions: boolean;
}

export interface RewardItem {
  readonly rewardId: string;
  readonly name: string;
  readonly tier: string;
  readonly initialStock: number;
  readonly remainingStock: number;
  readonly currentWindowQuota: number;
  readonly carryoverFromPrevious: number;
  readonly currentWindowRemaining: number;
  readonly availability: RewardAvailability;
  readonly thresholdDescription: string;
  readonly maxScoreMs?: number | null;
  readonly enabled: boolean;
}

export interface NewRewardInput {
  readonly name: string;
  readonly tier: string;
  readonly initialStock: number;
  readonly thresholdDescription: string;
  readonly maxScoreMs?: number | null;
  readonly enabled?: boolean;
}

export interface RewardWindowConfig {
  readonly eventStartAtMs: number;
  readonly eventDurationMs: number;
  readonly windowDurationMs: number;
  readonly currentWindowIndex: number;
  readonly totalWindows: number;
}

export interface RewardInventorySummary {
  readonly eventId: string;
  readonly windows: RewardWindowConfig;
  readonly items: readonly RewardItem[];
}

export interface RewardItemConfigUpdate {
  readonly rewardId: string;
  readonly initialStock: number;
  readonly thresholdDescription: string;
  readonly enabled: boolean;
}

export interface RewardPolicyUpdate {
  readonly eventDurationMs: number;
  readonly totalWindows: number;
  readonly items: readonly RewardItemConfigUpdate[];
}

export interface RewardClaim {
  readonly claimId: string;
  readonly claimCode: string;
  readonly eventId: string;
  readonly participantId: string;
  readonly playerName: string;
  readonly sessionId: string;
  readonly rewardId: string;
  readonly rewardName: string;
  readonly tier: string;
  readonly status: ClaimStatus;
  readonly createdAtMs: number;
  readonly claimedAtMs?: number;
}

export interface LeaderboardEntry {
  readonly resultId: string;
  readonly sessionId: string;
  readonly eventId: string;
  readonly playerName: string;
  readonly mode: GameMode;
  readonly difficulty: DifficultyLevel;
  readonly outcome: 'solved' | 'failed';
  readonly solvedModules: number;
  readonly totalModules: number;
  readonly elapsedMs: number;
  readonly strikes: number;
  readonly penaltyMs: number;
  readonly scoreMs: number;
  readonly source: ResultSource;
  readonly completedAtMs: number;
  readonly rank: number;
}

export interface LeaderboardQuery {
  readonly eventId?: string;
  readonly difficulty?: DifficultyLevel;
  readonly limit?: number;
}

export interface OfflineResultImport {
  readonly importId: string;
  readonly sessionId: string;
  readonly eventId: string;
  readonly playerName: string;
  readonly mode: GameMode;
  readonly difficulty: DifficultyLevel;
  readonly claimedElapsedMs: number;
  readonly claimedStrikes: number;
  readonly claimedScoreMs: number;
  readonly replayedValid: boolean;
  readonly validationErrors: readonly string[];
  readonly status: OfflineResultStatus;
  readonly reason?: string;
  readonly submittedAtMs: number;
  readonly reviewedAtMs?: number;
}

export interface SessionResultImport {
  readonly sessionId: string;
  readonly playerName: string;
  readonly status: string;
  readonly strikes: number;
  readonly scoreMs: number | null;
  readonly solvedCount: number;
  readonly totalCount: number;
}

export interface EventStats {
  readonly eventId: string;
  readonly totalRounds: number;
  readonly solvedRounds: number;
  readonly failedRounds: number;
  readonly successRate: number;
  readonly averageCompletionMs: number | null;
  readonly uniqueParticipants: number;
  readonly repeatPlays: number;
  readonly stockSummary: readonly {
    readonly rewardId: string;
    readonly name: string;
    readonly initialStock: number;
    readonly remainingStock: number;
  }[];
}

export interface SpectatorSessionSummary {
  readonly sessionId: string;
  readonly eventId: string;
  readonly playerName: string;
  readonly mode: GameMode;
  readonly difficulty: DifficultyLevel;
  readonly status: SessionStatus;
  readonly startedAtMs: number;
  readonly deadlineAtMs: number;
  readonly solvedModules: number;
  readonly totalModules: number;
  readonly strikes: number;
  readonly maxStrikes: number;
  readonly revision: number;
}

export interface PublicFunctionShooterShot {
  readonly moduleType: 'function-shooter';
  readonly functionType: 'linear' | 'quadratic' | 'sine' | 'cosine' | 'absolute';
  readonly params: Readonly<Record<string, number>>;
  readonly targetX: number;
  readonly targetY: number;
  readonly hit: boolean;
}

export interface SpectatorModuleEvent {
  readonly eventId: string;
  readonly sessionId: string;
  readonly instanceId: string;
  readonly moduleType: ModuleType;
  readonly summary: string;
  readonly outcome: 'hit' | 'miss' | 'solved';
  readonly timestampMs: number;
  readonly publicShot?: PublicFunctionShooterShot;
}

export interface SpectatorSnapshot {
  readonly eventId: string;
  readonly eventName: string;
  readonly joinPath: string;
  readonly serverTimeMs: number;
  readonly connectionState: ConnectionState;
  readonly featuredSessionId: string | null;
  readonly featuredSession: SpectatorSessionSummary | null;
  readonly activeSessions: readonly SpectatorSessionSummary[];
  readonly recentModuleEvents: readonly SpectatorModuleEvent[];
  readonly topRecord: LeaderboardEntry | null;
}

export interface PublicEventsResult {
  readonly events: readonly EventSummary[];
  readonly currentEventId: string;
}

export interface BoothApiError {
  readonly code: string;
  readonly message: string;
  readonly details?: Readonly<Record<string, string>>;
}

export type SpectatorListener = (snapshot: SpectatorSnapshot) => void;

export interface BoothAdapter {
  readonly isMock: boolean;
  getAuthState(): Promise<AdminAuthState>;
  verifyAdminSession(): Promise<boolean>;
  loginAdmin(password: string): Promise<AdminLoginResult>;
  logoutAdmin(): Promise<void>;
  listEvents(): Promise<readonly EventSummary[]>;
  listPublicEvents(): Promise<PublicEventsResult>;
  createEvent(eventName: string): Promise<DraftEventSettings>;
  selectEvent(eventId: string): Promise<DraftEventSettings>;
  closeEvent(eventId: string): Promise<void>;
  getModuleCatalog(): Promise<readonly ModuleCatalogEntry[]>;
  getSettings(eventId?: string): Promise<DraftEventSettings>;
  updateSettings(patch: Partial<Omit<DraftEventSettings, 'eventId'>>): Promise<DraftEventSettings>;
  startRound(playerName?: string): Promise<SpectatorSessionSummary>;
  resetSession(sessionId: string): Promise<void>;
  resetSpectator(): Promise<void>;
  resetEvent(newEventName?: string): Promise<DraftEventSettings>;
  selectFeaturedSession(sessionId: string | null): Promise<void>;
  getRewardInventory(): Promise<RewardInventorySummary>;
  createReward(input: NewRewardInput): Promise<RewardItem>;
  updateRewardConfig(update: RewardPolicyUpdate): Promise<RewardInventorySummary>;
  getRewardClaims(): Promise<readonly RewardClaim[]>;
  confirmRewardClaim(claimId: string): Promise<RewardClaim>;
  getLeaderboard(query?: LeaderboardQuery): Promise<readonly LeaderboardEntry[]>;
  getOfflineResults(): Promise<readonly OfflineResultImport[]>;
  importOfflineResult(rawPayload: string): Promise<OfflineResultImport>;
  approveOfflineResult(importId: string): Promise<OfflineResultImport>;
  rejectOfflineResult(importId: string, reason: string): Promise<OfflineResultImport>;
  importSessionResult(rawPayload: string): Promise<SessionResultImport>;
  getEventStats(eventId?: string): Promise<EventStats>;
  exportStatsCsv(): Promise<string>;
  getSpectatorSnapshot(sessionId?: string, eventId?: string): Promise<SpectatorSnapshot>;
  subscribeSpectator(listener: SpectatorListener, eventId?: string): () => void;
}
