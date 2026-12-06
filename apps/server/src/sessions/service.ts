import { randomUUID } from 'node:crypto';
import {
  createPrng,
  createRound,
  ENGINE_VERSION,
  generate,
  getPublicState,
  reduceRound,
  type BombFace,
  type Difficulty,
  type EngineAction,
  type EngineSnapshot,
  type RoundSettings,
  type RoundState,
  type StateValue,
} from '@codeorxplode/game-engine';
import { isUniqueConstraintError, withTransaction, type Db } from '../database/index.js';
import { toRoundSettings, type EventService } from '../events/index.js';
import {
  ContinuationPayloadError,
  parseOfflineActions,
  type OfflineActionInput,
} from './offline-continuation.js';
import { createToken, hashToken, tokenMatchesHash } from './tokens.js';

export const DIFFICULTIES: readonly Difficulty[] = ['easy', 'medium', 'hard'];
export const PLAYABLE_MODULE_IDS: readonly string[] = ['code-output', 'function-shooter', 'hold-button', 'ide-inspection', 'ide-keypad', 'letter-lock', 'product-pool', 'tech-questions', 'whack-an-ide', 'wires'];
export const DEFAULT_ROUND_SETTINGS: Omit<RoundSettings, 'difficulty'> = {
  durationMs: 90_000,
  maxStrikes: 3,
  strikePenaltyMs: 15_000,
  mode: 'solo',
};

const MAX_NICKNAME_LENGTH = 24;
const MAX_ID_LENGTH = 64;
const MAX_OFFLINE_FUTURE_SKEW_MS = 30_000;

export type RejectionReason =
  | 'DUPLICATE_ACTION'
  | 'STALE_REVISION'
  | 'INVALID_ACTION'
  | 'MODULE_NOT_FOUND'
  | 'MODULE_ALREADY_SOLVED'
  | 'ROUND_NOT_ACTIVE'
  | 'TIME_EXPIRED';

export type SessionEvent =
  | { readonly type: 'game:started' }
  | { readonly type: 'module:action'; readonly moduleId: string; readonly hit: boolean }
  | { readonly type: 'module:solved'; readonly moduleId: string }
  | { readonly type: 'game:strike'; readonly strikes: number }
  | {
      readonly type: 'game:finished';
      readonly status: 'solved' | 'failed' | 'abandoned';
      readonly reason: string;
      readonly scoreMs: number | null;
    };

export type SessionStatus = RoundState['status'] | 'abandoned';

export interface ModuleView {
  readonly instanceId: string;
  readonly moduleId: string;
  readonly face: BombFace;
  readonly slot: number;
  readonly publicState: StateValue;
}

export interface SessionOfflineInfo {
  readonly seed: string;
  readonly strikePenaltyMs: number;
}

export interface SessionView {
  readonly sessionId: string;
  readonly eventId: string | null;
  readonly nickname: string;
  readonly attempt: number | null;
  readonly difficulty: Difficulty;
  readonly status: SessionStatus;
  readonly engineVersion: string;
  readonly revision: number;
  readonly strikes: number;
  readonly maxStrikes: number;
  readonly solvedModuleIds: readonly string[];
  readonly modules: readonly ModuleView[];
  readonly serverTimeMs: number;
  readonly startedAtMs: number | null;
  readonly deadlineAtMs: number | null;
  readonly endedAtMs: number | null;
  readonly scoreMs: number | null;
  readonly reason: string | null;
  readonly offline?: SessionOfflineInfo;
}

export interface SessionUpdate {
  readonly sessionId: string;
  readonly session: SessionView;
  readonly events: readonly SessionEvent[];
}

export interface ActionOutcome extends SessionUpdate {
  readonly accepted: boolean;
  readonly rejectionReason?: RejectionReason;
}

export interface CreatedSession {
  readonly sessionId: string;
  readonly playerToken: string;
  readonly session: SessionView;
}

export type SessionErrorCode = 'NOT_FOUND' | 'UNAUTHORIZED' | 'INVALID_INPUT' | 'NOT_ACCEPTING' | 'CONFLICT';

export class SessionError extends Error {
  constructor(
    readonly code: SessionErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'SessionError';
  }
}

export interface SessionServiceOptions {
  db: Db;
  now?: () => number;
  roundSettings?: Partial<Omit<RoundSettings, 'difficulty'>>;
  events?: EventService;
}

type SessionSettings = Omit<RoundSettings, 'difficulty'>;

interface Placement {
  readonly instanceId: string;
  readonly moduleId: string;
  readonly face: BombFace;
  readonly slot: number;
}

interface StoredState {
  readonly round: RoundState;
  readonly placements: readonly Placement[];
}

interface SessionRow {
  session_id: string;
  seed: string;
  event_id: number | null;
  status: 'active' | 'won' | 'lost' | 'abandoned';
  state: string;
  player_token_hash: string;
  participant_id: string | null;
  nickname: string;
  attempt: number | null;
  difficulty: Difficulty;
  settings: string | null;
}

interface LoadedSession {
  readonly sessionId: string;
  readonly seed: string;
  readonly eventId: string | null;
  readonly dbStatus: SessionRow['status'];
  readonly tokenHash: string;
  readonly participantId: string | null;
  readonly nickname: string;
  readonly attempt: number | null;
  readonly difficulty: Difficulty;
  readonly settings: SessionSettings | null;
  readonly round: RoundState;
  readonly placements: readonly Placement[];
}

type Listener = (update: SessionUpdate) => void;

function requireString(value: unknown, field: string, maxLength: number): string {
  if (typeof value !== 'string' || !value.trim() || value.length > maxLength) {
    throw new SessionError('INVALID_INPUT', `${field} must be a non-empty string of at most ${maxLength} characters`);
  }
  return value.trim();
}

function parseDifficulty(value: unknown, fallback: Difficulty): Difficulty {
  if (value === undefined) return fallback;
  if (typeof value === 'string' && (DIFFICULTIES as readonly string[]).includes(value)) {
    return value as Difficulty;
  }
  throw new SessionError('INVALID_INPUT', `difficulty must be one of ${DIFFICULTIES.join(', ')}`);
}

const MODULE_FACES: readonly BombFace[] = ['right', 'back', 'left'];
const MODULE_SLOTS = MODULE_FACES.flatMap((face) => [0, 1, 2].map((slot) => ({ face, slot })));
const DEFAULT_BOMB_MODULE_COUNT = 3;

function sampleDistinct<T>(pool: readonly T[], count: number, random: () => number): T[] {
  const available = [...pool];
  return Array.from({ length: count }, () => {
    const index = Math.floor(random() * available.length);
    return available.splice(index, 1)[0]!;
  });
}

function planModules(
  seed: string,
  _difficulty: Difficulty,
  configuredModuleTypes?: readonly string[],
  configuredModuleCount?: number,
): Placement[] {
  const validConfigured = configuredModuleTypes
    ? [...new Set(configuredModuleTypes)].filter((id) => PLAYABLE_MODULE_IDS.includes(id))
    : [];
  const allowedModuleIds = validConfigured.length > 0 ? validConfigured : PLAYABLE_MODULE_IDS;
  const requestedCount = configuredModuleCount ?? DEFAULT_BOMB_MODULE_COUNT;
  const count = Math.max(1, Math.min(requestedCount, allowedModuleIds.length, MODULE_SLOTS.length));
  const sortedIds = [...allowedModuleIds].sort();
  const drawModules = createPrng(JSON.stringify(['layout-event', 'modules', seed, count]));
  const drawSlots = createPrng(JSON.stringify(['layout-event', 'slots', seed, count]));
  const selectedModules = sampleDistinct(sortedIds, count, drawModules);

  if (count <= MODULE_FACES.length) {
    const chosenFaces = sampleDistinct(MODULE_FACES, count, drawSlots);
    return selectedModules.map((moduleId, index) => {
      const face = chosenFaces[index]!;
      return {
        instanceId: `${face}:0`,
        moduleId,
        face,
        slot: 0,
      };
    });
  }

  return sampleDistinct(MODULE_SLOTS, count, drawSlots).map(({ face, slot }, index) => ({
    instanceId: `${face}:${slot}`,
    moduleId: selectedModules[index]!,
    face,
    slot,
  }));
}

function dbStatusFor(round: RoundState): SessionRow['status'] {
  if (round.status === 'solved') return 'won';
  if (round.status === 'failed') return 'lost';
  return 'active';
}

function isFinished(round: RoundState): round is Extract<RoundState, { status: 'solved' | 'failed' }> {
  return round.status === 'solved' || round.status === 'failed';
}

function describeTransition(previous: RoundState, next: RoundState, moduleId?: string): SessionEvent[] {
  const events: SessionEvent[] = [];
  if (previous.status === 'waiting' && next.status !== 'waiting') {
    events.push({ type: 'game:started' });
  }
  if (moduleId !== undefined && next.snapshot.revision !== previous.snapshot.revision) {
    const struck = next.strikes > previous.strikes;
    events.push({ type: 'module:action', moduleId, hit: !struck });
    if (struck) events.push({ type: 'game:strike', strikes: next.strikes });
    if (next.solvedModuleIds.length > previous.solvedModuleIds.length) {
      events.push({ type: 'module:solved', moduleId });
    }
  }
  if (!isFinished(previous) && isFinished(next)) {
    events.push({ type: 'game:finished', status: next.status, reason: next.reason, scoreMs: next.scoreMs });
  }
  return events;
}

export function createSessionService(options: SessionServiceOptions) {
  const { db } = options;
  const now = options.now ?? Date.now;
  const baseSettings = { ...DEFAULT_ROUND_SETTINGS, ...options.roundSettings };
  const listeners = new Set<Listener>();
  const timers = new Map<string, NodeJS.Timeout>();

  const selectSession = db.prepare(
    `SELECT session_id, seed, event_id, status, state, player_token_hash, participant_id, nickname, attempt, difficulty, settings
     FROM sessions WHERE session_id = ?`,
  );
  const selectActiveSessionIds = db.prepare("SELECT session_id FROM sessions WHERE status = 'active' ORDER BY id");
  const selectActiveSessionIdsByEvent = db.prepare(
    "SELECT session_id FROM sessions WHERE status = 'active' AND event_id = ? ORDER BY id",
  );
  const insertSession = db.prepare(`
    INSERT INTO sessions
      (session_id, event_id, seed, engine_version, revision, status, state, player_token_hash, participant_id, nickname,
       difficulty, settings)
    VALUES
      (@sessionId, @eventId, @seed, @engineVersion, 0, 'active', @state, @tokenHash, @participantId, @nickname,
       @difficulty, @settings)
  `);
  const updateSession = db.prepare(`
    UPDATE sessions
    SET state = @state, revision = @revision, status = @status, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    WHERE session_id = @sessionId
  `);
  const countPreviousAttempts = db.prepare(`
    SELECT COUNT(*) AS count FROM sessions
    WHERE event_id IS @eventId AND session_id <> @sessionId AND attempt IS NOT NULL
      AND (lower(trim(nickname)) = lower(trim(@nickname)) OR (@participantId IS NOT NULL AND participant_id = @participantId))
  `);
  const assignAttempt = db.prepare('UPDATE sessions SET attempt = @attempt WHERE session_id = @sessionId AND attempt IS NULL');
  const abandonSession = db.prepare(
    "UPDATE sessions SET status = 'abandoned', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE session_id = ?",
  );
  const selectAction = db.prepare('SELECT session_id FROM actions WHERE action_id = ?');
  const insertAction = db.prepare(
    'INSERT INTO actions (action_id, session_id, module_id, revision, payload) VALUES (?, ?, ?, ?, ?)',
  );
  const insertResult = db.prepare(`
    INSERT INTO results (session_id, player_name, outcome, score, time_ms, strikes, solved_modules, difficulty)
    VALUES (@sessionId, @nickname, @outcome, @score, @timeMs, @strikes, @solvedModules, @difficulty)
    ON CONFLICT (session_id) DO UPDATE SET
      outcome = excluded.outcome, score = excluded.score, time_ms = excluded.time_ms,
      strikes = excluded.strikes, solved_modules = excluded.solved_modules
  `);

  function load(sessionId: unknown): LoadedSession {
    const row = typeof sessionId === 'string' ? (selectSession.get(sessionId) as SessionRow | undefined) : undefined;
    if (!row) {
      throw new SessionError('NOT_FOUND', 'Session not found');
    }
    const state = JSON.parse(row.state) as StoredState;
    return {
      sessionId: row.session_id,
      seed: row.seed,
      eventId: row.event_id === null ? null : String(row.event_id),
      dbStatus: row.status,
      tokenHash: row.player_token_hash,
      participantId: row.participant_id,
      nickname: row.nickname,
      attempt: row.attempt,
      difficulty: row.difficulty,
      settings: row.settings ? (JSON.parse(row.settings) as SessionSettings) : null,
      round: state.round,
      placements: state.placements,
    };
  }

  function toView(session: LoadedSession): SessionView {
    const { round } = session;
    const publicSnapshot = getPublicState(round.snapshot);
    const modules = session.placements.map((placement) => ({
      ...placement,
      publicState: publicSnapshot.modules.find((module) => module.moduleId === placement.moduleId)?.publicState ?? null,
    }));
    const started = round.status === 'waiting' ? undefined : round;
    const finished = isFinished(round) ? round : undefined;
    const abandoned = session.dbStatus === 'abandoned';
    return {
      sessionId: session.sessionId,
      eventId: session.eventId,
      nickname: session.nickname,
      attempt: session.attempt,
      difficulty: session.difficulty,
      status: abandoned ? 'abandoned' : round.status,
      engineVersion: publicSnapshot.engineVersion,
      revision: publicSnapshot.revision,
      strikes: round.strikes,
      maxStrikes: started?.settings.maxStrikes ?? session.settings?.maxStrikes ?? baseSettings.maxStrikes,
      solvedModuleIds: round.solvedModuleIds,
      modules,
      serverTimeMs: now(),
      startedAtMs: started?.startedAt ?? null,
      deadlineAtMs: started?.deadline ?? null,
      endedAtMs: finished?.endedAt ?? null,
      scoreMs: finished?.scoreMs ?? null,
      reason: abandoned ? 'abandoned' : (finished?.reason ?? null),
    };
  }

  function toPlayerView(session: LoadedSession): SessionView {
    const { round } = session;
    const strikePenaltyMs = round.status === 'waiting'
      ? (session.settings ?? baseSettings).strikePenaltyMs
      : round.settings.strikePenaltyMs;
    return { ...toView(session), offline: { seed: session.seed, strikePenaltyMs } };
  }

  function withAttempt(session: LoadedSession): LoadedSession {
    if (session.attempt !== null) return session;
    const previous = countPreviousAttempts.get({
      eventId: session.eventId === null ? null : Number(session.eventId),
      sessionId: session.sessionId,
      nickname: session.nickname,
      participantId: session.participantId,
    }) as { count: number };
    const attempt = previous.count + 1;
    assignAttempt.run({ attempt, sessionId: session.sessionId });
    return { ...session, attempt };
  }

  function save(session: LoadedSession, round: RoundState): LoadedSession {
    const state: StoredState = { round, placements: session.placements };
    updateSession.run({
      sessionId: session.sessionId,
      state: JSON.stringify(state),
      revision: round.snapshot.revision,
      status: dbStatusFor(round),
    });
    if (isFinished(round)) {
      insertResult.run({
        sessionId: session.sessionId,
        nickname: session.nickname,
        outcome: round.status === 'solved' ? 'won' : 'lost',
        score: round.scoreMs,
        timeMs: round.endedAt - round.startedAt,
        strikes: round.strikes,
        solvedModules: round.solvedModuleIds.length,
        difficulty: session.difficulty,
      });
    }
    return { ...session, round, dbStatus: dbStatusFor(round) };
  }

  function publish(update: SessionUpdate): void {
    for (const listener of listeners) {
      listener(update);
    }
  }

  function cancelTimer(sessionId: string): void {
    const timer = timers.get(sessionId);
    if (timer) {
      clearTimeout(timer);
      timers.delete(sessionId);
    }
  }

  function scheduleDeadline(session: LoadedSession): void {
    cancelTimer(session.sessionId);
    if (session.dbStatus !== 'active' || session.round.status !== 'playing') return;
    const delay = Math.max(0, session.round.deadline - now());
    const timer = setTimeout(() => {
      timers.delete(session.sessionId);
      expireIfDue(session.sessionId);
    }, delay);
    timer.unref();
    timers.set(session.sessionId, timer);
  }

  function expireInTransaction(session: LoadedSession): { session: LoadedSession; events: SessionEvent[] } {
    if (session.dbStatus !== 'active' || session.round.status !== 'playing' || now() < session.round.deadline) {
      return { session, events: [] };
    }
    const next = reduceRound(session.round, { type: 'tick', now: now() });
    return { session: save(session, next), events: describeTransition(session.round, next) };
  }

  function expireIfDue(sessionId: string): SessionUpdate | undefined {
    const { session, events } = withTransaction(db, () => expireInTransaction(load(sessionId)));
    if (events.length === 0) return undefined;
    cancelTimer(sessionId);
    const update = { sessionId, session: toView(session), events };
    publish(update);
    return update;
  }

  function authorize(sessionId: unknown, token: unknown): LoadedSession {
    const session = load(sessionId);
    if (typeof token !== 'string' || !tokenMatchesHash(token, session.tokenHash)) {
      throw new SessionError('UNAUTHORIZED', 'Invalid player token');
    }
    return session;
  }

  function resolveCreateEvent(eventId: unknown) {
    if (!options.events) return undefined;
    if (eventId === undefined || eventId === null || (typeof eventId === 'string' && eventId.trim() === '')) {
      throw new SessionError('INVALID_INPUT', 'eventId is required');
    }
    if (typeof eventId !== 'string') {
      throw new SessionError('INVALID_INPUT', 'eventId must be a string');
    }
    let id: number;
    try {
      id = options.events.resolveStrictEventId(eventId.trim());
    } catch {
      throw new SessionError('NOT_FOUND', 'Event not found');
    }
    const event = options.events.getById(id);
    if (event.status !== 'active') {
      throw new SessionError('NOT_ACCEPTING', 'This event has ended');
    }
    if (!event.settings.acceptingSessions) {
      throw new SessionError('NOT_ACCEPTING', 'The booth is not accepting new rounds right now');
    }
    return event;
  }

  function create(input: { nickname?: unknown; participantId?: unknown; difficulty?: unknown; eventId?: unknown }): CreatedSession {
    const nickname = requireString(input.nickname, 'nickname', MAX_NICKNAME_LENGTH);
    const participantId =
      input.participantId === undefined ? null : requireString(input.participantId, 'participantId', MAX_ID_LENGTH);
    const event = resolveCreateEvent(input.eventId);
    const difficulty = parseDifficulty(input.difficulty, event?.settings.difficulty ?? 'easy');
    const settings: SessionSettings = event ? toRoundSettings(event.settings) : baseSettings;
    const sessionId = randomUUID();
    const seed = randomUUID();
    const placements = planModules(seed, difficulty, event?.settings.activeModuleTypes, event?.settings.moduleCount);
    const snapshot: EngineSnapshot = {
      sessionId,
      revision: 0,
      engineVersion: ENGINE_VERSION,
      modules: [...new Set(placements.map((placement) => placement.moduleId))].map((moduleId) =>
        generate(moduleId, seed),
      ),
    };
    const round = createRound(snapshot);
    const playerToken = createToken();
    const state: StoredState = { round, placements };
    insertSession.run({
      sessionId,
      eventId: event?.id ?? null,
      seed,
      engineVersion: ENGINE_VERSION,
      state: JSON.stringify(state),
      tokenHash: hashToken(playerToken),
      participantId,
      nickname,
      difficulty,
      settings: JSON.stringify(settings),
    });
    return { sessionId, playerToken, session: toPlayerView(load(sessionId)) };
  }

  function get(sessionId: unknown): SessionView {
    const session = load(sessionId);
    const pastDeadline =
      session.dbStatus === 'active' && session.round.status === 'playing' && now() >= session.round.deadline;
    if (!pastDeadline) return toView(session);
    expireIfDue(session.sessionId);
    return toView(load(session.sessionId));
  }

  function getForPlayer(sessionId: unknown, token: unknown): SessionView {
    authorize(sessionId, token);
    get(sessionId);
    return toPlayerView(load(sessionId));
  }

  function listActive(eventId?: unknown): SessionView[] {
    let rows: unknown[];
    if (eventId === undefined || eventId === '') {
      rows = selectActiveSessionIds.all();
    } else if (options.events) {
      let resolvedId: number;
      try {
        resolvedId = options.events.resolveEventId(eventId);
      } catch {
        throw new SessionError('NOT_FOUND', 'Event not found');
      }
      rows = selectActiveSessionIdsByEvent.all(resolvedId);
    } else {
      const id = typeof eventId === 'string' && /^\d+$/.test(eventId) ? Number(eventId) : NaN;
      if (!Number.isSafeInteger(id)) {
        throw new SessionError('INVALID_INPUT', 'eventId must be an integer');
      }
      rows = selectActiveSessionIdsByEvent.all(id);
    }
    return rows
      .map((row) => (row as { session_id: string }).session_id)
      .map((sessionId) => get(sessionId))
      .filter((session) => session.status === 'waiting' || session.status === 'playing');
  }

  function start(sessionId: unknown, token: unknown): SessionUpdate {
    authorize(sessionId, token);
    const { session, events } = withTransaction(db, () => {
      const current = load(sessionId);
      if (current.dbStatus !== 'active' || current.round.status !== 'waiting') {
        return { session: current, events: [] as SessionEvent[] };
      }
      const next = reduceRound(current.round, {
        type: 'start',
        now: now(),
        settings: { ...(current.settings ?? baseSettings), difficulty: current.difficulty },
      });
      return { session: save(withAttempt(current), next), events: describeTransition(current.round, next) };
    });
    scheduleDeadline(session);
    const update = { sessionId: session.sessionId, session: toView(session), events };
    if (events.length > 0) publish(update);
    return { ...update, session: toPlayerView(session) };
  }

  function reject(session: LoadedSession, rejectionReason: RejectionReason, events: SessionEvent[] = []): ActionOutcome {
    return { sessionId: session.sessionId, accepted: false, rejectionReason, session: toView(session), events };
  }

  function evaluateAction(
    current: LoadedSession,
    input: { actionId: string; moduleId: string; revision: number; payload: unknown },
  ): ActionOutcome & { stored: LoadedSession } {
    const existing = selectAction.get(input.actionId);
    if (existing) {
      return { ...reject(current, 'DUPLICATE_ACTION'), stored: current };
    }
    if (current.dbStatus !== 'active' || current.round.status !== 'playing') {
      return { ...reject(current, 'ROUND_NOT_ACTIVE'), stored: current };
    }
    const expired = expireInTransaction(current);
    if (expired.events.length > 0) {
      return { ...reject(expired.session, 'TIME_EXPIRED', expired.events), stored: expired.session };
    }
    if (input.revision !== current.round.snapshot.revision) {
      return { ...reject(current, 'STALE_REVISION'), stored: current };
    }
    if (!current.round.snapshot.modules.some((module) => module.moduleId === input.moduleId)) {
      return { ...reject(current, 'MODULE_NOT_FOUND'), stored: current };
    }
    if (current.round.solvedModuleIds.includes(input.moduleId)) {
      return { ...reject(current, 'MODULE_ALREADY_SOLVED'), stored: current };
    }

    const action: EngineAction = {
      sessionId: current.sessionId,
      actionId: input.actionId,
      moduleId: input.moduleId,
      revision: input.revision,
      payload: input.payload,
    };
    const next = reduceRound(current.round, { type: 'action', now: now(), action });
    if (next === current.round) {
      return { ...reject(current, 'INVALID_ACTION'), stored: current };
    }

    try {
      insertAction.run(
        input.actionId,
        current.sessionId,
        input.moduleId,
        input.revision,
        JSON.stringify(input.payload ?? null),
      );
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        return { ...reject(current, 'DUPLICATE_ACTION'), stored: current };
      }
      throw error;
    }
    const stored = save(current, next);
    return {
      sessionId: current.sessionId,
      accepted: true,
      session: toView(stored),
      events: describeTransition(current.round, next, input.moduleId),
      stored,
    };
  }

  function submitAction(
    sessionId: unknown,
    token: unknown,
    input: { actionId?: unknown; moduleId?: unknown; revision?: unknown; payload?: unknown },
  ): ActionOutcome {
    authorize(sessionId, token);
    const actionId = requireString(input.actionId, 'actionId', MAX_ID_LENGTH);
    const moduleId = requireString(input.moduleId, 'moduleId', MAX_ID_LENGTH);
    if (typeof input.revision !== 'number' || !Number.isSafeInteger(input.revision) || input.revision < 0) {
      throw new SessionError('INVALID_INPUT', 'revision must be a non-negative integer');
    }
    const revision = input.revision;

    const { stored, ...outcome } = withTransaction(db, () =>
      evaluateAction(load(sessionId), { actionId, moduleId, revision, payload: input.payload }),
    );
    if (stored.dbStatus !== 'active') cancelTimer(stored.sessionId);
    else if (outcome.accepted) scheduleDeadline(stored);
    if (outcome.events.length > 0) {
      publish({ sessionId: outcome.sessionId, session: outcome.session, events: outcome.events });
    }
    return outcome;
  }

  function resumableRound(round: RoundState): Extract<RoundState, { status: 'playing' }> | undefined {
    if (round.status === 'playing') return round;
    if (round.status !== 'failed' || round.reason !== 'expired') return undefined;
    return {
      status: 'playing',
      snapshot: round.snapshot,
      strikes: round.strikes,
      actionIds: round.actionIds,
      solvedModuleIds: round.solvedModuleIds,
      settings: round.settings,
      startedAt: round.startedAt,
      deadline: round.deadline,
      lastEventAt: round.startedAt,
    };
  }

  function finishEvents(previous: RoundState, next: RoundState): SessionEvent[] {
    if (!isFinished(previous) || !isFinished(next)) return describeTransition(previous, next);
    return previous.status === next.status && previous.scoreMs === next.scoreMs
      ? []
      : [{ type: 'game:finished', status: next.status, reason: next.reason, scoreMs: next.scoreMs }];
  }

  function applyOfflineInTransaction(
    current: LoadedSession,
    actions: readonly OfflineActionInput[],
  ): { session: LoadedSession; events: SessionEvent[] } {
    const pendingActions = actions.filter(
      (action) => !selectAction.get(action.actionId) && !current.round.actionIds.includes(action.actionId),
    );
    if (pendingActions.length === 0) {
      return { session: current, events: [] };
    }
    const base = current.dbStatus === 'abandoned' ? undefined : resumableRound(current.round);
    if (!base) {
      throw new SessionError('CONFLICT', 'This round has already ended on the booth server');
    }
    let round: RoundState = base;
    for (const input of pendingActions) {
      if (round.status !== 'playing') break;
      if (input.atMs > now() + MAX_OFFLINE_FUTURE_SKEW_MS) {
        throw new SessionError('INVALID_INPUT', 'An offline action is dated in the future');
      }
      const action: EngineAction = {
        sessionId: current.sessionId,
        actionId: input.actionId,
        moduleId: input.moduleId,
        revision: input.revision,
        payload: input.payload,
      };
      const next = reduceRound(round, { type: 'action', now: Math.max(input.atMs, round.lastEventAt), action });
      if (next === round) {
        throw new SessionError('CONFLICT', 'The offline moves do not match this round');
      }
      if (next.actionIds.includes(input.actionId)) {
        insertAction.run(input.actionId, current.sessionId, input.moduleId, input.revision, JSON.stringify(input.payload ?? null));
      }
      round = next;
    }
    if (round.status === 'playing' && now() >= round.deadline) {
      round = reduceRound(round, { type: 'tick', now: now() });
    }
    if (round === current.round) {
      return { session: current, events: [] };
    }
    return { session: save(current, round), events: finishEvents(current.round, round) };
  }

  function applyOfflineActions(sessionId: string, actions: readonly OfflineActionInput[]): SessionUpdate {
    const { session, events } = withTransaction(db, () => applyOfflineInTransaction(load(sessionId), actions));
    if (session.dbStatus === 'active') scheduleDeadline(session);
    else cancelTimer(session.sessionId);
    const update = { sessionId: session.sessionId, session: toView(session), events };
    if (events.length > 0) publish(update);
    return update;
  }

  function readOfflineActions(value: unknown): OfflineActionInput[] {
    try {
      return parseOfflineActions(value);
    } catch (error) {
      if (error instanceof ContinuationPayloadError) throw new SessionError('INVALID_INPUT', error.message);
      throw error;
    }
  }

  function submitOfflineActions(sessionId: unknown, token: unknown, actions: unknown): SessionView {
    const session = authorize(sessionId, token);
    applyOfflineActions(session.sessionId, readOfflineActions(actions));
    return toPlayerView(load(session.sessionId));
  }

  function reset(sessionId: unknown): SessionUpdate {
    const session = withTransaction(db, () => {
      const current = load(sessionId);
      if (current.dbStatus === 'active') {
        abandonSession.run(current.sessionId);
      }
      return load(current.sessionId);
    });
    cancelTimer(session.sessionId);
    const events: SessionEvent[] = [{ type: 'game:finished', status: 'abandoned', reason: 'abandoned', scoreMs: null }];
    const update = { sessionId: session.sessionId, session: toView(session), events };
    publish(update);
    return update;
  }

  function resumeActiveSessions(): void {
    for (const row of selectActiveSessionIds.all()) {
      const sessionId = (row as { session_id: string }).session_id;
      const session = load(sessionId);
      if (session.round.status !== 'playing') continue;
      if (now() >= session.round.deadline) {
        expireIfDue(sessionId);
      } else {
        scheduleDeadline(session);
      }
    }
  }

  function subscribe(listener: Listener): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  function close(): void {
    for (const sessionId of [...timers.keys()]) cancelTimer(sessionId);
    listeners.clear();
  }

  return {
    create,
    get,
    getForPlayer,
    listActive,
    start,
    submitAction,
    submitOfflineActions,
    reset,
    expireIfDue,
    resumeActiveSessions,
    authorize: (sessionId: unknown, token: unknown) => {
      authorize(sessionId, token);
    },
    subscribe,
    close,
  };
}

export type SessionService = ReturnType<typeof createSessionService>;
