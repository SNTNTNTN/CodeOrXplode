import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ModuleAttempt } from '../../modules/registry.js';
import { reconcilePendingActions, type OfflineStorage, type PendingAction } from '../../offline/index.js';
import { fromSessionView, type RoundController } from './game-round.js';
import { saveActiveOnlineRound } from './round-storage.js';
import { createUniqueId } from './unique-id.js';
import { createReconcileTransport, type ActionResponse, type SessionApi, type SessionView } from './session-api.js';

export const SYNC_RETRY_MS = 4_000;

const SETTLED_REJECTIONS = new Set(['STALE_REVISION', 'DUPLICATE_ACTION']);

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

function attemptFrom(before: SessionView, moduleId: string, payload: unknown, response: ActionResponse, at: number): ModuleAttempt | undefined {
  if (!response.accepted && SETTLED_REJECTIONS.has(response.rejectionReason ?? '')) {
    return undefined;
  }
  const previousState = before.modules.find((module) => module.moduleId === moduleId)?.publicState ?? null;
  const outcome = !response.accepted ? 'rejected' : response.session.strikes > before.strikes ? 'miss' : 'hit';
  return { outcome, payload, previousState, at };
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
  createActionId = createUniqueId,
}: OnlineRoundOptions): RoundController {
  const [remote, setRemote] = useState({ session: initialSession, receivedAt: initialReceivedAt });
  const [pending, setPending] = useState<readonly PendingAction[]>(initialPending);
  const [attempts, setAttempts] = useState<Readonly<Record<string, ModuleAttempt>>>({});
  const [reachable, setReachable] = useState(true);
  const flushing = useRef(false);
  const flushAgain = useRef(false);

  const model = useMemo(() => fromSessionView(remote.session, remote.receivedAt), [remote]);

  const applySession = useCallback((session: SessionView) => {
    const receivedAt = clock();
    setRemote((current) => (session.revision < current.session.revision ? current : { session, receivedAt }));
    void saveActiveOnlineRound(storage, { sessionId, token, session, receivedAt });
  }, [clock, storage, sessionId, token]);

  const flush = useCallback(async () => {
    if (flushing.current) {
      flushAgain.current = true;
      return;
    }
    flushing.current = true;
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
    } finally {
      flushing.current = false;
      setPending(await storage.listPendingActions(sessionId).catch(() => []));
    }
  }, [api, token, storage, sessionId, clock, applySession]);

  const sendAction = useCallback((moduleId: string, payload: unknown) => {
    if (model.status !== 'playing' || (model.deadline !== null && clock() >= model.deadline)) {
      return;
    }
    if (pending.some((action) => action.moduleId === moduleId)) {
      return;
    }
    const action: PendingAction = { sessionId, actionId: createActionId(), moduleId, payload, queuedAt: clock() };
    setPending((current) => [...current, action]);
    void storage.enqueuePendingAction(action).then(() => flush(), () => flush());
  }, [model.status, model.deadline, pending, sessionId, createActionId, clock, storage, flush]);

  useEffect(() => {
    void flush();
  }, [flush]);

  useEffect(() => {
    const onOnline = () => void flush();
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [flush]);

  const needsSync = pending.length > 0 || !reachable;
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
    const timer = setTimeout(() => void flush(), Math.max(0, model.deadline - clock()) + 250);
    return () => clearTimeout(timer);
  }, [model.status, model.deadline, clock, flush]);

  return {
    mode: 'online',
    model,
    connection: !reachable ? 'offline' : pending.length > 0 ? 'syncing' : 'online',
    pendingModuleIds: [...new Set(pending.map((action) => action.moduleId))],
    attempts,
    offlineResult: null,
    resultError: null,
    sendAction,
  };
}
