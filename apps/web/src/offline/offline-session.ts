import { syncOfflineClock, type OfflineRound } from './offline-round.js';
import type { OfflineStorage } from './storage.js';

export const ACTIVE_ROUND_KEY = 'activeOfflineSessionId';

export async function saveActiveOfflineRound(storage: OfflineStorage, record: OfflineRound): Promise<void> {
  await storage.saveRound(record);
  await storage.saveConfig(ACTIVE_ROUND_KEY, record.sessionId);
}

export async function resumeActiveOfflineRound(storage: OfflineStorage, now: number): Promise<OfflineRound | undefined> {
  const sessionId = await storage.loadConfig<string>(ACTIVE_ROUND_KEY);
  if (!sessionId) return undefined;
  const stored = await storage.loadRound(sessionId);
  if (!stored) return undefined;
  const record = syncOfflineClock(stored, now);
  if (record !== stored) {
    await storage.saveRound(record);
  }
  return record;
}
