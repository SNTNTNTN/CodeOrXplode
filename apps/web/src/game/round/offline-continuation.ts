import { ENGINE_VERSION, generate, reduceRound, type EngineSnapshot, type RoundState } from '@codeorxplode/game-engine';
import type { SessionOfflineAction, SessionOfflineInfo, SessionView } from './session-api.js';

export const CONTINUATION_KEY_PREFIX = 'offlineContinuation:';
export const ADMIN_IMPORT_HASH = 'import=';

export interface OfflineContinuation {
  readonly base: SessionView;
  readonly receivedAt: number;
  readonly info: SessionOfflineInfo;
  readonly actions: readonly SessionOfflineAction[];
}

export interface LocalActionInput {
  readonly actionId: string;
  readonly moduleId: string;
  readonly payload: unknown;
}

export interface LocalActionResult {
  readonly round: RoundState;
  readonly action: SessionOfflineAction | null;
}

export function continuationKey(sessionId: string): string {
  return `${CONTINUATION_KEY_PREFIX}${sessionId}`;
}

export function canContinueOffline(session: SessionView, info: SessionOfflineInfo | undefined): info is SessionOfflineInfo {
  return info !== undefined
    && session.status === 'playing'
    && session.startedAtMs !== null
    && session.deadlineAtMs !== null
    && session.engineVersion === ENGINE_VERSION;
}

export function toServerTime(continuation: Pick<OfflineContinuation, 'base' | 'receivedAt'>, localMs: number): number {
  return Math.round(localMs + continuation.base.serverTimeMs - continuation.receivedAt);
}

function createLocalRound(base: SessionView, info: SessionOfflineInfo): RoundState {
  const startedAt = base.startedAtMs ?? base.serverTimeMs;
  const deadline = base.deadlineAtMs ?? base.serverTimeMs;
  const publicStates = new Map(base.modules.map((module) => [module.moduleId, module.publicState]));
  const snapshot: EngineSnapshot = {
    sessionId: base.sessionId,
    revision: base.revision,
    engineVersion: base.engineVersion,
    modules: [...publicStates.entries()].map(([moduleId, publicState]) => ({ ...generate(moduleId, info.seed), publicState })),
  };
  return {
    status: 'playing',
    snapshot,
    strikes: base.strikes,
    actionIds: [],
    solvedModuleIds: base.solvedModuleIds,
    settings: {
      durationMs: Math.max(1, deadline - startedAt),
      maxStrikes: base.maxStrikes,
      strikePenaltyMs: info.strikePenaltyMs,
      mode: 'solo',
      difficulty: base.difficulty,
    },
    startedAt,
    deadline,
    lastEventAt: startedAt,
  };
}

export function applyLocalAction(round: RoundState, input: LocalActionInput, atMs: number): LocalActionResult {
  if (round.status !== 'playing') {
    return { round, action: null };
  }
  const at = Math.max(Math.round(atMs), round.lastEventAt);
  const action: SessionOfflineAction = {
    actionId: input.actionId,
    moduleId: input.moduleId,
    revision: round.snapshot.revision,
    atMs: at,
    payload: input.payload ?? null,
  };
  const next = reduceRound(round, {
    type: 'action',
    now: at,
    action: { sessionId: round.snapshot.sessionId, actionId: action.actionId, moduleId: action.moduleId, revision: action.revision, payload: action.payload },
  });
  return { round: next, action: next.actionIds.includes(action.actionId) ? action : null };
}

export function replayContinuation(continuation: OfflineContinuation, serverNow: number): RoundState {
  let round = createLocalRound(continuation.base, continuation.info);
  for (const action of continuation.actions) {
    round = applyLocalAction(round, action, action.atMs).round;
  }
  return round.status === 'playing' ? reduceRound(round, { type: 'tick', now: Math.max(serverNow, round.lastEventAt) }) : round;
}

export function toLocalSessionView(continuation: OfflineContinuation, round: RoundState, serverNow: number): SessionView {
  const publicStates = new Map(round.snapshot.modules.map((module) => [module.moduleId, module.publicState]));
  const finished = round.status === 'solved' || round.status === 'failed';
  return {
    ...continuation.base,
    status: round.status,
    revision: round.snapshot.revision,
    strikes: round.strikes,
    solvedModuleIds: round.solvedModuleIds,
    modules: continuation.base.modules.map((module) => ({ ...module, publicState: publicStates.get(module.moduleId) ?? module.publicState })),
    serverTimeMs: serverNow,
    deadlineAtMs: round.status === 'waiting' ? continuation.base.deadlineAtMs : round.deadline,
    endedAtMs: finished ? round.endedAt : null,
    scoreMs: finished ? round.scoreMs : null,
    reason: finished ? round.reason : null,
  };
}

export function startContinuation(
  base: SessionView,
  receivedAt: number,
  info: SessionOfflineInfo,
  pending: readonly (LocalActionInput & { readonly queuedAt: number })[],
): OfflineContinuation {
  const empty: OfflineContinuation = { base, receivedAt, info, actions: [] };
  let round = createLocalRound(base, info);
  const actions: SessionOfflineAction[] = [];
  for (const entry of pending) {
    const result = applyLocalAction(round, entry, toServerTime(empty, entry.queuedAt));
    round = result.round;
    if (result.action) actions.push(result.action);
  }
  return { ...empty, actions };
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function deflate(bytes: Uint8Array): Promise<Uint8Array | null> {
  if (typeof CompressionStream !== 'function') return null;
  try {
    const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  } catch {
    return null;
  }
}

export async function encodeContinuationCode(sessionId: string, actions: readonly SessionOfflineAction[]): Promise<string> {
  const json = JSON.stringify({
    s: sessionId,
    a: actions.map((action) => [action.actionId, action.moduleId, action.revision, action.atMs, action.payload ?? null]),
  });
  const bytes = new TextEncoder().encode(json);
  const compressed = await deflate(bytes);
  return compressed ? `cxo1.${toBase64Url(compressed)}` : `cxo0.${toBase64Url(bytes)}`;
}

export function buildAdminImportUrl(origin: string, code: string): string {
  return `${origin}/admin#${ADMIN_IMPORT_HASH}${code}`;
}
