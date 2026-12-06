import type { Difficulty } from '@codeorxplode/game-engine';
import type { ReplayModuleId } from '@codeorxplode/game-engine/replay';
import { GAME_MODULE_IDS } from '../../modules/registry.js';
import { getParticipantId } from './participant-id.js';
import {
  ACTIVE_ROUND_KEY,
  createOfflineRound,
  isOfflineResultSynced,
  listOfflineResults,
  loadOfflineTicket,
  OfflineEngineVersionError,
  requestOfflineTicket,
  resumeActiveOfflineRound,
  saveActiveOfflineRound,
  saveOfflineTicket,
  startOfflineRound,
  syncOfflineClock,
  type OfflineResultExport,
  type OfflineRound,
  type OfflineStorage,
  type OfflineTicket,
  type PendingAction,
} from '../../offline/index.js';
import { TEST_ROUND_DIFFICULTY, TEST_ROUND_SETTINGS } from './game-round.js';
import { ACTIVE_ONLINE_ROUND_KEY, clearActiveRounds, saveActiveOnlineRound, type StoredOnlineRound } from './round-storage.js';
import { SessionApiError, type SessionApi, type SessionView } from './session-api.js';

export const REPLAY_MODULE_IDS: readonly ReplayModuleId[] = ['function-shooter', 'product-pool'];

const DIFFICULTIES: readonly Difficulty[] = ['easy', 'medium', 'hard'];

export interface OnlineRoundSource {
  readonly kind: 'online';
  readonly storage: OfflineStorage;
  readonly api: SessionApi;
  readonly sessionId: string;
  readonly token: string;
  readonly session: SessionView;
  readonly receivedAt: number;
  readonly pending: readonly PendingAction[];
  readonly ticketRequest: Promise<void> | null;
}

export interface OfflineRoundSource {
  readonly kind: 'offline';
  readonly storage: OfflineStorage;
  readonly record: OfflineRound;
  readonly ticket: OfflineTicket | null;
  readonly result: OfflineResultExport | null;
  readonly synced: boolean;
}

export type RoundSource = OnlineRoundSource | OfflineRoundSource;

export interface BootstrapOptions {
  readonly storage: OfflineStorage;
  readonly api: SessionApi;
  readonly eventId: string;
  readonly nickname: string;
  readonly fresh: boolean;
  readonly practiceSeed: string | null;
  readonly offlineModuleId: ReplayModuleId | null;
  readonly createSeed: () => string;
  readonly clock?: () => number;
}

export function parseReplayModuleId(value: string | null): ReplayModuleId | null {
  return REPLAY_MODULE_IDS.find((moduleId) => moduleId === value) ?? null;
}

function toDifficulty(value: string): Difficulty {
  return DIFFICULTIES.find((difficulty) => difficulty === value) ?? TEST_ROUND_DIFFICULTY;
}

function ticketMatchesEvent(ticket: OfflineTicket, eventId: string): boolean {
  return ticket.eventId === eventId;
}

async function onlineSource(options: BootstrapOptions, stored: StoredOnlineRound, ticketRequest: Promise<void> | null): Promise<OnlineRoundSource> {
  const { storage, api } = options;
  return {
    kind: 'online',
    storage,
    api,
    sessionId: stored.sessionId,
    token: stored.token,
    session: stored.session,
    receivedAt: stored.receivedAt,
    pending: await storage.listPendingActions(stored.sessionId),
    ticketRequest,
  };
}

async function offlineSource(storage: OfflineStorage, record: OfflineRound): Promise<OfflineRoundSource> {
  const [ticket, results, synced] = await Promise.all([
    loadOfflineTicket(storage),
    listOfflineResults(storage),
    isOfflineResultSynced(storage, record.sessionId),
  ]);
  return {
    kind: 'offline',
    storage,
    record,
    ticket: ticket?.sessionId === record.sessionId ? ticket : null,
    result: results.find((entry) => entry.sessionId === record.sessionId) ?? null,
    synced,
  };
}

async function resumeOnline(options: BootstrapOptions): Promise<OnlineRoundSource | null> {
  const { storage, api, eventId, clock = Date.now } = options;
  const stored = await storage.loadConfig<StoredOnlineRound>(ACTIVE_ONLINE_ROUND_KEY);
  if (!stored) {
    return null;
  }
  if (stored.session.eventId && stored.session.eventId !== eventId) {
    return null;
  }
  try {
    let session = await api.get(stored.sessionId, stored.token);
    if (session.eventId && session.eventId !== eventId) {
      return null;
    }
    if (session.status === 'waiting') {
      session = await api.start(stored.sessionId, stored.token);
    }
    const refreshed = { ...stored, session, receivedAt: clock() };
    await saveActiveOnlineRound(storage, refreshed);
    return onlineSource(options, refreshed, null);
  } catch (error) {
    if (error instanceof SessionApiError && !error.unreachable) {
      await storage.saveConfig(ACTIVE_ONLINE_ROUND_KEY, undefined);
      return null;
    }
    return onlineSource(options, stored, null);
  }
}

async function resumeOffline(storage: OfflineStorage, eventId: string, clock: () => number): Promise<OfflineRoundSource | null> {
  try {
    const record = await resumeActiveOfflineRound(storage, clock());
    if (!record) {
      return null;
    }
    const ticket = await loadOfflineTicket(storage);
    if (ticket && ticket.sessionId === record.sessionId && !ticketMatchesEvent(ticket, eventId)) {
      return null;
    }
    return offlineSource(storage, record);
  } catch (error) {
    if (error instanceof OfflineEngineVersionError) {
      await storage.saveConfig(ACTIVE_ROUND_KEY, undefined);
      return null;
    }
    throw error;
  }
}

async function requestTicketIfMissing(options: BootstrapOptions): Promise<void> {
  const { storage, nickname, eventId, offlineModuleId } = options;
  const existing = await loadOfflineTicket(storage);
  if (existing && ticketMatchesEvent(existing, eventId) && (offlineModuleId === null || existing.moduleId === offlineModuleId)) {
    const played = await storage.loadRound(existing.sessionId);
    if (!played) {
      return;
    }
  }
  const ticket = await requestOfflineTicket({
    nickname,
    eventId,
    ...(offlineModuleId ? { moduleId: offlineModuleId } : {}),
  });
  await saveOfflineTicket(storage, ticket);
}

async function startOnline(options: BootstrapOptions): Promise<OnlineRoundSource> {
  const { storage, api, nickname, eventId, clock = Date.now } = options;
  const created = await api.create(nickname, eventId, getParticipantId());
  const session = await api.start(created.sessionId, created.playerToken);
  const stored: StoredOnlineRound = { sessionId: created.sessionId, token: created.playerToken, session, receivedAt: clock() };
  await saveActiveOnlineRound(storage, stored);
  const ticketRequest = requestTicketIfMissing(options).catch(() => undefined);
  return onlineSource(options, stored, ticketRequest);
}

async function startOfflineRecord(storage: OfflineStorage, record: OfflineRound, settings: typeof TEST_ROUND_SETTINGS, now: number): Promise<OfflineRound> {
  const started = startOfflineRound(record, settings, now);
  await saveActiveOfflineRound(storage, started);
  return started;
}

async function startTicketRound(options: BootstrapOptions, ticket: OfflineTicket): Promise<OfflineRoundSource> {
  const { storage, clock = Date.now } = options;
  const existing = await storage.loadRound(ticket.sessionId);
  if (existing) {
    const record = syncOfflineClock(existing, clock());
    await saveActiveOfflineRound(storage, record);
    return offlineSource(storage, record);
  }
  const record = createOfflineRound({
    sessionId: ticket.sessionId,
    seed: ticket.seed,
    difficulty: toDifficulty(ticket.settings.difficulty),
    moduleIds: [ticket.moduleId],
  });
  return offlineSource(storage, await startOfflineRecord(storage, record, ticket.settings, clock()));
}

async function startPractice(options: BootstrapOptions, seed: string): Promise<OfflineRoundSource> {
  const { storage, clock = Date.now } = options;
  const sessionId = `practice-${seed}`;
  const existing = await storage.loadRound(sessionId).catch(() => undefined);
  if (existing) {
    const record = syncOfflineClock(existing, clock());
    await saveActiveOfflineRound(storage, record);
    return offlineSource(storage, record);
  }
  const record = createOfflineRound({ sessionId, seed, difficulty: TEST_ROUND_DIFFICULTY, moduleIds: GAME_MODULE_IDS });
  return offlineSource(storage, await startOfflineRecord(storage, record, TEST_ROUND_SETTINGS, clock()));
}

export async function bootstrapRound(options: BootstrapOptions): Promise<RoundSource> {
  const { storage, eventId, clock = Date.now } = options;
  if (options.practiceSeed) {
    await storage.saveConfig(ACTIVE_ONLINE_ROUND_KEY, undefined);
    return startPractice(options, options.practiceSeed);
  }
  if (!options.fresh) {
    const resumed = (await resumeOnline(options)) ?? (await resumeOffline(storage, eventId, clock));
    if (resumed) {
      return resumed;
    }
  }
  await clearActiveRounds(storage);
  try {
    return await startOnline(options);
  } catch (error) {
    if (error instanceof SessionApiError && !error.unreachable) {
      throw error;
    }
    const ticket = await loadOfflineTicket(storage);
    if (ticket && ticketMatchesEvent(ticket, eventId) && (options.offlineModuleId === null || ticket.moduleId === options.offlineModuleId)) {
      return startTicketRound(options, ticket);
    }
    return startPractice(options, options.createSeed());
  }
}
