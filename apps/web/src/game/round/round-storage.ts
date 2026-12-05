import { ACTIVE_ROUND_KEY, openOfflineStorage, type OfflineRound, type OfflineStorage, type PendingAction } from '../../offline/index.js';
import type { SessionView } from './session-api.js';

export const ACTIVE_ONLINE_ROUND_KEY = 'activeOnlineRound';
export const PLAYER_NICKNAME_KEY = 'playerNickname';

export interface StoredOnlineRound {
  readonly sessionId: string;
  readonly token: string;
  readonly session: SessionView;
  readonly receivedAt: number;
}

export function createMemoryStorage(): OfflineStorage {
  const rounds = new Map<string, OfflineRound>();
  const config = new Map<string, unknown>();
  let pending: PendingAction[] = [];
  return {
    saveRound: async (record) => {
      rounds.set(record.sessionId, record);
    },
    loadRound: async (sessionId) => rounds.get(sessionId),
    listRounds: async () => [...rounds.values()],
    deleteRound: async (sessionId) => {
      rounds.delete(sessionId);
    },
    async enqueuePendingAction(action) {
      if (pending.some((entry) => entry.actionId === action.actionId)) return false;
      pending = [...pending, action];
      return true;
    },
    listPendingActions: async (sessionId) => pending.filter((entry) => entry.sessionId === sessionId),
    removePendingAction: async (actionId) => {
      pending = pending.filter((entry) => entry.actionId !== actionId);
    },
    saveConfig: async (key, value) => {
      config.set(key, value);
    },
    loadConfig: async <T,>(key: string) => config.get(key) as T | undefined,
    close: () => undefined,
  };
}

export async function openRoundStorage(): Promise<OfflineStorage> {
  try {
    return await openOfflineStorage();
  } catch {
    return createMemoryStorage();
  }
}

export async function clearActiveRounds(storage: OfflineStorage): Promise<void> {
  await storage.saveConfig(ACTIVE_ONLINE_ROUND_KEY, undefined);
  await storage.saveConfig(ACTIVE_ROUND_KEY, undefined);
}

export async function saveActiveOnlineRound(storage: OfflineStorage, round: StoredOnlineRound): Promise<void> {
  await storage.saveConfig(ACTIVE_ONLINE_ROUND_KEY, round);
}
