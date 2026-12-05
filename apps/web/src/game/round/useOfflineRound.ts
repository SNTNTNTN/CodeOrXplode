import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { moduleRegistry, type ModuleAttempt } from '../../modules/registry.js';
import {
  applyOfflineMove,
  clearOfflineTicket,
  createOfflineResultExport,
  saveActiveOfflineRound,
  saveOfflineResult,
  syncOfflineClock,
  type OfflineResultExport,
  type OfflineRound,
  type OfflineStorage,
  type OfflineTicket,
} from '../../offline/index.js';
import { fromOfflineRound, type RoundController } from './game-round.js';

export const OFFLINE_TICK_MS = 250;

export interface OfflineRoundOptions {
  readonly storage: OfflineStorage;
  readonly record: OfflineRound;
  readonly ticket: OfflineTicket | null;
  readonly result: OfflineResultExport | null;
  readonly clock?: () => number;
  readonly createActionId?: () => string;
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
  clock = Date.now,
  createActionId = () => globalThis.crypto.randomUUID(),
}: OfflineRoundOptions): RoundController {
  const [record, setRecord] = useState(initialRecord);
  const [attempts, setAttempts] = useState<Readonly<Record<string, ModuleAttempt>>>({});
  const [result, setResult] = useState(initialResult);
  const [resultError, setResultError] = useState<string | null>(null);
  const recordRef = useRef(record);
  const attemptsRef = useRef(attempts);
  recordRef.current = record;
  attemptsRef.current = attempts;
  const playing = record.round.status === 'playing';
  const finished = isFinished(record);
  const revision = record.round.snapshot.revision;
  const status = record.round.status;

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
    if (!finished || !ticket || result || ticket.sessionId !== recordRef.current.sessionId) {
      return;
    }
    try {
      const exported = exportOfflineResult(ticket, recordRef.current);
      setResult(exported);
      void saveOfflineResult(storage, exported).then(() => clearOfflineTicket(storage));
    } catch (error) {
      setResultError(error instanceof Error ? error.message : 'The offline result could not be created');
    }
  }, [finished, ticket, result, storage]);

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

  return {
    mode: result || ticket?.sessionId === record.sessionId ? 'offline' : 'practice',
    model,
    connection: 'offline',
    pendingModuleIds: [],
    attempts,
    offlineResult: result,
    resultError,
    sendAction,
  };
}
