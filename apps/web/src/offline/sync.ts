import type { OfflineStorage, PendingAction } from './storage.js';

export interface ServerSessionState {
  readonly revision: number;
  readonly status: string;
}

export interface ServerActionRequest {
  readonly actionId: string;
  readonly moduleId: string;
  readonly revision: number;
  readonly payload: unknown;
}

export interface ServerActionResponse<Session extends ServerSessionState> {
  readonly accepted: boolean;
  readonly rejectionReason?: string;
  readonly session: Session;
}

export interface ReconcileTransport<Session extends ServerSessionState> {
  fetchSession(sessionId: string): Promise<Session>;
  sendAction(sessionId: string, action: ServerActionRequest): Promise<ServerActionResponse<Session>>;
}

export interface DroppedAction {
  readonly actionId: string;
  readonly reason: string;
}

export interface ReconcileResult<Session extends ServerSessionState> {
  readonly session: Session;
  readonly applied: readonly string[];
  readonly duplicates: readonly string[];
  readonly dropped: readonly DroppedAction[];
  readonly remaining: readonly string[];
}

const ACTIVE_STATUSES = new Set(['waiting', 'playing']);

function toRequest(action: PendingAction, revision: number): ServerActionRequest {
  return { actionId: action.actionId, moduleId: action.moduleId, revision, payload: action.payload };
}

export async function reconcilePendingActions<Session extends ServerSessionState>(
  storage: OfflineStorage,
  transport: ReconcileTransport<Session>,
  sessionId: string,
): Promise<ReconcileResult<Session>> {
  const pending = await storage.listPendingActions(sessionId);
  let session = await transport.fetchSession(sessionId);
  const applied: string[] = [];
  const duplicates: string[] = [];
  const dropped: DroppedAction[] = [];

  for (const [index, action] of pending.entries()) {
    if (!ACTIVE_STATUSES.has(session.status)) {
      for (const leftover of pending.slice(index)) {
        await storage.removePendingAction(leftover.actionId);
        dropped.push({ actionId: leftover.actionId, reason: 'ROUND_NOT_ACTIVE' });
      }
      break;
    }

    let response = await transport.sendAction(sessionId, toRequest(action, session.revision));
    session = response.session;
    if (response.rejectionReason === 'STALE_REVISION') {
      response = await transport.sendAction(sessionId, toRequest(action, session.revision));
      session = response.session;
    }
    if (response.rejectionReason === 'STALE_REVISION') {
      return { session, applied, duplicates, dropped, remaining: pending.slice(index).map((entry) => entry.actionId) };
    }

    await storage.removePendingAction(action.actionId);
    if (response.accepted) {
      applied.push(action.actionId);
    } else if (response.rejectionReason === 'DUPLICATE_ACTION') {
      duplicates.push(action.actionId);
    } else {
      dropped.push({ actionId: action.actionId, reason: response.rejectionReason ?? 'REJECTED' });
    }
  }

  return { session, applied, duplicates, dropped, remaining: [] };
}
