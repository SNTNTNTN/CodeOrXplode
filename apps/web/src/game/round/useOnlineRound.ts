import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createId } from './create-id.js';
import type { ModuleAttempt } from '../../modules/registry.js';
import { reconcilePendingActions, type OfflineStorage, type PendingAction } from '../../offline/index.js';
import { fromSessionView, type RoundController } from './game-round.js';
import {
  applyLocalAction,
  canContinueOffline,
  continuationKey,
  encodeContinuationCode,
  replayContinuation,
  startContinuation,
  toLocalSessionView,
  toServerTime,
  type OfflineContinuation,
} from './offline-continuation.js';
import { saveActiveOnlineRound } from './round-storage.js';
import {
  createReconcileTransport,
  SessionApiError,
  type ActionResponse,
  type SessionApi,
  type SessionOfflineInfo,
  type SessionView,
} from './session-api.js';

export const SYNC_RETRY_MS = 4_000;

const SETTLED_REJECTIONS = new Set(['STALE_REVISION', 'DUPLICATE_ACTION']);
const DEADLINE_GRACE_MS = 50;

export interface OnlineRoundOptions {
  readonly storage: OfflineStorage;
  readonly api: SessionApi;
  readonly sessionId: string;
  readonly token: string;
  readonly session: SessionView;
  readonly receivedAt: number;
  readonly initialPending: readonly PendingAction[];
  readonly clock?: () => number;
  readonly createActionId?: () => string;
}

interface RemoteState {
  readonly session: SessionView;
  readonly receivedAt: number;
}

function attemptFrom(before: SessionView, moduleId: string, payload: unknown, response: ActionResponse, at: number): ModuleAttempt | undefined {
  if (!response.accepted && SETTLED_REJECTIONS.has(response.rejectionReason ?? '')) {
    return undefined;
  }
  const previousState = before.modules.find((module) => module.moduleId === moduleId)?.publicState ?? null;
  const outcome = !response.accepted ? 'rejected' : response.session.strikes > before.strikes ? 'miss' : 'hit';
  return { outcome, payload, previousState, at };
}

function isBrowserOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

export function useOnlineRound({
  storage,
  api,
  sessionId,
  token,
  session: initialSession,
  receivedAt: initialReceivedAt,
  initialPending,
  clock = Date.now,
  createActionId = createId,
}: OnlineRoundOptions): RoundController {
  const [remote, setRemote] = useState<RemoteState>({ session: initialSession, receivedAt: initialReceivedAt });
  const [pending, setPending] = useState<readonly PendingAction[]>(initialPending);
  const [attempts, setAttempts] = useState<Readonly<Record<string, ModuleAttempt>>>({});
  const [reachable, setReachable] = useState(true);
  const [continuation, setContinuationState] = useState<OfflineContinuation | null>(null);
  const [offlineCode, setOfflineCode] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const remoteRef = useRef(remote);
  const continuationRef = useRef<OfflineContinuation | null>(null);
  const offlineInfo = useRef<SessionOfflineInfo | undefined>(initialSession.offline);
  const flushing = useRef(false);
  const flushAgain = useRef(false);
  const syncing = useRef(false);

  const localRound = useMemo(() => {
    if (!continuation) return null;
    const at = clock();
    const serverNow = toServerTime(continuation, at);
    return { view: toLocalSessionView(continuation, replayContinuation(continuation, serverNow), serverNow), at };
  }, [continuation, clock, tick]);

  const model = useMemo(
    () => (localRound ? fromSessionView(localRound.view, localRound.at) : fromSessionView(remote.session, remote.receivedAt)),
    [localRound, remote],
  );

  const setContinuation = useCallback((next: OfflineContinuation | null) => {
    continuationRef.current = next;
    setContinuationState(next);
    if (!next) setOfflineCode(null);
    void storage.saveConfig(continuationKey(sessionId), next ?? undefined).catch(() => undefined);
  }, [storage, sessionId]);

  const applySession = useCallback((session: SessionView) => {
    if (session.offline) offlineInfo.current = session.offline;
    const merged = session.offline || !offlineInfo.current ? session : { ...session, offline: offlineInfo.current };
    const receivedAt = clock();
    setRemote((current) => {
      const next = merged.revision < current.session.revision ? current : { session: merged, receivedAt };
      remoteRef.current = next;
      return next;
    });
    void saveActiveOnlineRound(storage, { sessionId, token, session: merged, receivedAt });
  }, [clock, storage, sessionId, token]);

  const enterOffline = useCallback(async (): Promise<boolean> => {
    if (continuationRef.current) return true;
    const { session, receivedAt } = remoteRef.current;
    const info = session.offline ?? offlineInfo.current;
    if (!canContinueOffline(session, info)) return false;
    const queued = await storage.listPendingActions(sessionId).catch(() => [] as PendingAction[]);
    if (continuationRef.current) return true;
    setContinuation(startContinuation(session, receivedAt, info, queued));
    await Promise.all(queued.map((action) => storage.removePendingAction(action.actionId))).catch(() => undefined);
    setPending([]);
    return true;
  }, [storage, sessionId, setContinuation]);

  const syncContinuation = useCallback(async () => {
    const current = continuationRef.current;
    if (!current || syncing.current) return;
    syncing.current = true;
    try {
      const session = current.actions.length > 0
        ? await api.sendOfflineActions(sessionId, token, current.actions)
        : await api.get(sessionId, token);
      const sentIds = new Set(current.actions.map((action) => action.actionId));
      const latest = continuationRef.current;
      const remaining = (latest?.actions ?? []).filter((action) => !sentIds.has(action.actionId));
      const info = session.offline ?? offlineInfo.current;
      if (latest && remaining.length > 0 && canContinueOffline(session, info)) {
        setContinuation({ base: session, receivedAt: clock(), info, actions: remaining });
      } else {
        setContinuation(null);
      }
      applySession(session);
      setReachable(true);
      setSyncError(null);
    } catch (error) {
      if (error instanceof SessionApiError && !error.unreachable) {
        setSyncError(error.message);
        setContinuation(null);
      } else {
        setReachable(false);
      }
    } finally {
      syncing.current = false;
    }
  }, [api, sessionId, token, clock, applySession, setContinuation]);

  const flush = useCallback(async () => {
    if (continuationRef.current) {
      await syncContinuation();
      return;
    }
    if (flushing.current) {
      flushAgain.current = true;
      return;
    }
    flushing.current = true;
    let offline = false;
    try {
      do {
        flushAgain.current = false;
        const transport = createReconcileTransport(api, token, (before, request, response) => {
          const attempt = attemptFrom(before, request.moduleId, request.payload, response, clock());
          if (attempt) {
            setAttempts((current) => ({ ...current, [request.moduleId]: attempt }));
          }
          applySession(response.session);
        });
        const result = await reconcilePendingActions(storage, transport, sessionId);
        applySession(result.session);
        setReachable(true);
      } while (flushAgain.current);
    } catch {
      setReachable(false);
      offline = true;
    } finally {
      flushing.current = false;
      setPending(await storage.listPendingActions(sessionId).catch(() => []));
    }
    if (offline) await enterOffline();
  }, [api, token, storage, sessionId, clock, applySession, syncContinuation, enterOffline]);

  const applyOfflineAction = useCallback((current: OfflineContinuation, moduleId: string, payload: unknown) => {
    const at = clock();
    const serverNow = toServerTime(current, at);
    const round = replayContinuation(current, serverNow);
    if (round.status !== 'playing') {
      setTick((value) => value + 1);
      return;
    }
    const previousState = round.snapshot.modules.find((module) => module.moduleId === moduleId)?.publicState ?? null;
    const result = applyLocalAction(round, { actionId: createActionId(), moduleId, payload }, serverNow);
    if (!result.action) {
      setAttempts((existing) => ({ ...existing, [moduleId]: { outcome: 'rejected', payload, previousState, at } }));
      setTick((value) => value + 1);
      return;
    }
    const outcome = result.round.strikes > round.strikes ? 'miss' : 'hit';
    setAttempts((existing) => ({ ...existing, [moduleId]: { outcome, payload, previousState, at } }));
    setContinuation({ ...current, actions: [...current.actions, result.action] });
  }, [clock, createActionId, setContinuation]);

  const sendAction = useCallback((moduleId: string, payload: unknown) => {
    const current = continuationRef.current;
    if (current) {
      applyOfflineAction(current, moduleId, payload);
      return;
    }
    if (model.status !== 'playing' || (model.deadline !== null && clock() >= model.deadline)) {
      return;
    }
    if (pending.some((action) => action.moduleId === moduleId)) {
      return;
    }
    if (isBrowserOffline()) {
      void enterOffline().then((entered) => {
        const started = continuationRef.current;
        if (entered && started) applyOfflineAction(started, moduleId, payload);
      });
      return;
    }
    const action: PendingAction = { sessionId, actionId: createActionId(), moduleId, payload, queuedAt: clock() };
    setPending((current) => [...current, action]);
    void storage.enqueuePendingAction(action).then(() => flush(), () => flush());
  }, [model.status, model.deadline, pending, sessionId, createActionId, clock, storage, flush, enterOffline, applyOfflineAction]);

  useEffect(() => {
    let active = true;
    void storage.loadConfig<OfflineContinuation>(continuationKey(sessionId)).then((stored) => {
      if (active && stored && stored.base.sessionId === sessionId && !continuationRef.current) {
        continuationRef.current = stored;
        setContinuationState(stored);
        setReachable(false);
      }
    }, () => undefined);
    return () => {
      active = false;
    };
  }, [storage, sessionId]);

  useEffect(() => {
    void flush();
  }, [flush]);

  useEffect(() => {
    const onOnline = () => void flush();
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [flush]);

  const needsSync = continuation !== null || pending.length > 0 || !reachable;
  useEffect(() => {
    if (!needsSync) {
      return undefined;
    }
    const interval = setInterval(() => void flush(), SYNC_RETRY_MS);
    return () => clearInterval(interval);
  }, [needsSync, flush]);

  useEffect(() => {
    if (model.status !== 'playing' || model.deadline === null) {
      return undefined;
    }
    const timer = setTimeout(() => {
      setTick((value) => value + 1);
      void flush();
    }, Math.max(0, model.deadline - clock()) + (continuation ? DEADLINE_GRACE_MS : 250));
    return () => clearTimeout(timer);
  }, [model.status, model.deadline, clock, flush, continuation]);

  const finished = model.status === 'solved' || model.status === 'failed';
  const needsCode = continuation !== null && finished && continuation.actions.length > 0;
  useEffect(() => {
    if (!needsCode || !continuation) {
      return undefined;
    }
    let active = true;
    void encodeContinuationCode(sessionId, continuation.actions).then((code) => {
      if (active) setOfflineCode(code);
    }, () => undefined);
    return () => {
      active = false;
    };
  }, [needsCode, continuation, sessionId]);

  return {
    mode: 'online',
    model,
    connection: continuation || !reachable ? 'offline' : pending.length > 0 ? 'syncing' : 'online',
    pendingModuleIds: continuation ? [] : [...new Set(pending.map((action) => action.moduleId))],
    attempts,
    offlineResult: null,
    offlineCode: needsCode ? offlineCode : undefined,
    resultError: syncError,
    sendAction,
  };
}
