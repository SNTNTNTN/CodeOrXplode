import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { moduleRegistry, type ModuleAttempt } from '../../modules/registry.js';
import {
  applyOfflineMove,
  clearOfflineTicket,
  createOfflineResultExport,
  saveActiveOfflineRound,
  saveOfflineResult,
  syncOfflineClock,
  syncPendingOfflineResults,
  type OfflineResultExport,
  type OfflineResultSyncStatus,
  type OfflineRound,
  type OfflineStorage,
  type OfflineTicket,
} from '../../offline/index.js';
import { fromOfflineRound, type RoundController } from './game-round.js';
import { SYNC_RETRY_MS } from './useOnlineRound.js';
import { createUniqueId } from './unique-id.js';

export const OFFLINE_TICK_MS = 250;

export interface OfflineRoundOptions {
  readonly storage: OfflineStorage;
  readonly record: OfflineRound;
  readonly ticket: OfflineTicket | null;
  readonly result: OfflineResultExport | null;
  readonly synced?: boolean;
  readonly clock?: () => number;
  readonly createActionId?: () => string;
  readonly fetchImpl?: typeof fetch;
}

function isFinished(record: OfflineRound): boolean {
  return record.round.status === 'solved' || record.round.status === 'failed';
}

function settledAt(record: OfflineRound, moduleId: string, attempt: ModuleAttempt | undefined): number {
  const getSettleMs = moduleRegistry[moduleId]?.getSettleMs;
  const last = [...record.actionLog].reverse().find((entry) => entry.moduleId === moduleId);
  return getSettleMs && last ? last.at + getSettleMs(attempt) : 0;
}

export function exportOfflineResult(ticket: OfflineTicket, record: OfflineRound): OfflineResultExport {
  const { round } = record;
  if (round.status === 'waiting') {
    throw new Error('The offline round has not started');
  }
  return createOfflineResultExport(ticket, {
    startedAt: round.startedAt,
    endedAt: round.status === 'playing' ? null : round.endedAt,
    actions: record.actionLog.map(({ revision, at, payload }) => ({ revision, at, payload })),
  });
}

export function useOfflineRound({
  storage,
  record: initialRecord,
  ticket,
  result: initialResult,
  synced = false,
  clock = Date.now,
  createActionId = createUniqueId,
  fetchImpl = globalThis.fetch,
}: OfflineRoundOptions): RoundController {
  const [record, setRecord] = useState(initialRecord);
  const [attempts, setAttempts] = useState<Readonly<Record<string, ModuleAttempt>>>({});
  const [result, setResult] = useState(initialResult);
  const [resultError, setResultError] = useState<string | null>(null);
  const [syncStatus, setSyncStatus] = useState<OfflineResultSyncStatus>(synced ? 'uploaded' : 'pending');
  const [syncError, setSyncError] = useState<string | null>(null);
  const recordRef = useRef(record);
  const attemptsRef = useRef(attempts);
  const syncingRef = useRef(false);
  recordRef.current = record;
  attemptsRef.current = attempts;
  const playing = record.round.status === 'playing';
  const finished = isFinished(record);
  const revision = record.round.snapshot.revision;
  const status = record.round.status;
  const sessionId = record.sessionId;

  const syncOfflineResult = useCallback(async () => {
    if (syncingRef.current || !result) {
      return;
    }
    syncingRef.current = true;
    setSyncStatus('syncing');
    setSyncError(null);
    try {
      const summary = await syncPendingOfflineResults(storage, fetchImpl);
      if (summary.uploaded.some((entry) => entry.sessionId === sessionId)) {
        setSyncStatus('uploaded');
        setSyncError(null);
        return;
      }
      const rejected = summary.rejected.find((entry) => entry.sessionId === sessionId);
      if (rejected) {
        setSyncStatus('error');
        setSyncError(rejected.message);
        return;
      }
      if (!summary.remaining.includes(sessionId)) {
        setSyncStatus('uploaded');
        setSyncError(null);
        return;
      }
      setSyncStatus('pending');
    } catch {
      setSyncStatus('pending');
    } finally {
      syncingRef.current = false;
    }
  }, [storage, fetchImpl, result, sessionId]);

  useEffect(() => {
    if (!playing) {
      return undefined;
    }
    const interval = setInterval(() => setRecord((current) => syncOfflineClock(current, clock())), OFFLINE_TICK_MS);
    return () => clearInterval(interval);
  }, [playing, clock]);

  useEffect(() => {
    void saveActiveOfflineRound(storage, recordRef.current);
  }, [storage, revision, status]);

  useEffect(() => {
    if (!finished || !ticket || result || synced || ticket.sessionId !== recordRef.current.sessionId) {
      return;
    }
    try {
      const exported = exportOfflineResult(ticket, recordRef.current);
      void saveOfflineResult(storage, exported)
        .then(() => clearOfflineTicket(storage))
        .then(() => setResult(exported));
    } catch (error) {
      setResultError(error instanceof Error ? error.message : 'The offline result could not be created');
    }
  }, [finished, ticket, result, synced, storage]);

  const needsUpload = result !== null && syncStatus === 'pending';

  useEffect(() => {
    if (!needsUpload) {
      return undefined;
    }
    void syncOfflineResult();
    const onOnline = () => void syncOfflineResult();
    window.addEventListener('online', onOnline);
    const interval = setInterval(() => void syncOfflineResult(), SYNC_RETRY_MS);
    return () => {
      window.removeEventListener('online', onOnline);
      clearInterval(interval);
    };
  }, [needsUpload, syncOfflineResult]);

  const sendAction = useCallback((moduleId: string, payload: unknown) => {
    const now = clock();
    const current = syncOfflineClock(recordRef.current, now);
    if (current.round.status !== 'playing' || now < settledAt(current, moduleId, attemptsRef.current[moduleId])) {
      return;
    }
    const before = fromOfflineRound(current);
    const move = applyOfflineMove(current, { actionId: createActionId(), moduleId, payload }, now);
    const after = fromOfflineRound(move.record);
    const attempt: ModuleAttempt = {
      outcome: !move.accepted ? 'rejected' : after.strikes > before.strikes ? 'miss' : 'hit',
      payload,
      previousState: before.publicStates[moduleId] ?? null,
      at: now,
    };
    recordRef.current = move.record;
    attemptsRef.current = { ...attemptsRef.current, [moduleId]: attempt };
    setRecord(move.record);
    setAttempts(attemptsRef.current);
  }, [clock, createActionId]);

  const model = useMemo(() => fromOfflineRound(record), [record]);
  const isTrackedOffline = synced || result !== null || ticket?.sessionId === record.sessionId;
  const connection = syncStatus === 'syncing' ? 'syncing' : syncStatus === 'uploaded' ? 'online' : 'offline';

  return {
    mode: isTrackedOffline ? 'offline' : 'practice',
    model,
    connection,
    pendingModuleIds: [],
    attempts,
    offlineResult: result,
    offlineSyncStatus: isTrackedOffline ? syncStatus : undefined,
    offlineSyncError: syncError,
    retryOfflineSync: isTrackedOffline ? () => void syncOfflineResult() : undefined,
    resultError,
    sendAction,
  };
}
