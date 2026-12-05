import { listOfflineResults, removeOfflineResult, type OfflineResultExport } from './result-payload.js';
import type { OfflineStorage } from './storage.js';

export const OFFLINE_RESULTS_PATH = '/api/offline/results';
export const SYNCED_OFFLINE_SESSIONS_KEY = 'syncedOfflineSessions';

const MAX_TRACKED_SYNCED_SESSIONS = 32;

export type OfflineResultSyncStatus = 'pending' | 'syncing' | 'uploaded' | 'error';

export interface SubmittedOfflineResult {
  readonly importId: string;
  readonly sessionId: string;
  readonly status: 'pending' | 'approved' | 'rejected' | 'duplicate';
  readonly replayedValid: boolean;
  readonly validationErrors: readonly string[];
  readonly reason?: string;
}

export interface SubmitOfflineResultResponse {
  readonly result: SubmittedOfflineResult;
  readonly duplicate: boolean;
}

export interface RejectedOfflineResult {
  readonly sessionId: string;
  readonly status: number;
  readonly message: string;
}

export interface SyncOfflineResultsSummary {
  readonly uploaded: readonly SubmittedOfflineResult[];
  readonly rejected: readonly RejectedOfflineResult[];
  readonly remaining: readonly string[];
}

export class OfflineResultSyncError extends Error {
  constructor(
    readonly status: number,
    readonly retryable: boolean,
    message: string,
  ) {
    super(message);
    this.name = 'OfflineResultSyncError';
  }
}

function isPermanentClientError(status: number): boolean {
  return status >= 400 && status < 500 && status !== 408 && status !== 429;
}

export async function isOfflineResultSynced(storage: OfflineStorage, sessionId: string): Promise<boolean> {
  const synced = (await storage.loadConfig<string[]>(SYNCED_OFFLINE_SESSIONS_KEY)) ?? [];
  return synced.includes(sessionId);
}

export async function markOfflineResultSynced(storage: OfflineStorage, sessionId: string): Promise<void> {
  const synced = (await storage.loadConfig<string[]>(SYNCED_OFFLINE_SESSIONS_KEY)) ?? [];
  const next = [...synced.filter((entry) => entry !== sessionId), sessionId].slice(-MAX_TRACKED_SYNCED_SESSIONS);
  await storage.saveConfig(SYNCED_OFFLINE_SESSIONS_KEY, next);
}

export async function submitOfflineResult(
  result: OfflineResultExport,
  fetchImpl: typeof fetch = globalThis.fetch,
): Promise<SubmitOfflineResultResponse> {
  let response: Response;
  try {
    response = await fetchImpl(OFFLINE_RESULTS_PATH, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ payload: result.payload }),
    });
  } catch {
    throw new OfflineResultSyncError(0, true, 'Booth server is unreachable');
  }

  const body = (await response.json().catch(() => ({}))) as {
    result?: SubmittedOfflineResult;
    duplicate?: boolean;
    message?: string;
  };

  if (!response.ok || !body.result) {
    const retryable = !isPermanentClientError(response.status);
    throw new OfflineResultSyncError(
      response.status,
      retryable,
      body.message ?? `Offline result upload failed (HTTP ${response.status})`,
    );
  }

  return {
    result: body.result,
    duplicate: Boolean(body.duplicate),
  };
}

export async function syncPendingOfflineResults(
  storage: OfflineStorage,
  fetchImpl: typeof fetch = globalThis.fetch,
): Promise<SyncOfflineResultsSummary> {
  const queued = await listOfflineResults(storage);
  const uploaded: SubmittedOfflineResult[] = [];
  const rejected: RejectedOfflineResult[] = [];
  const remaining: string[] = [];

  for (const entry of queued) {
    try {
      const response = await submitOfflineResult(entry, fetchImpl);
      await removeOfflineResult(storage, entry.sessionId);
      await markOfflineResultSynced(storage, entry.sessionId);
      uploaded.push(response.result);
    } catch (error) {
      if (error instanceof OfflineResultSyncError && !error.retryable) {
        await removeOfflineResult(storage, entry.sessionId);
        rejected.push({
          sessionId: entry.sessionId,
          status: error.status,
          message: error.message,
        });
      } else {
        remaining.push(entry.sessionId);
      }
    }
  }

  return { uploaded, rejected, remaining };
}
