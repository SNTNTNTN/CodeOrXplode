import { randomUUID } from 'node:crypto';
import { ENGINE_VERSION, type Difficulty, type RoundSettings, type RoundState } from '@codeorxplode/game-engine';
import {
  REPLAY_FORMAT,
  REPLAY_FORMAT_VERSION,
  REPLAY_MODULE_IDS,
  ReplayError,
  runReplay,
  type EngineReplay,
  type ReplayModuleId,
  type ReplayResult,
} from '@codeorxplode/game-engine/replay';
import { withTransaction, type Db } from '../database/index.js';
import { toRoundSettings, type EventService } from '../events/index.js';
import { createToken, DEFAULT_ROUND_SETTINGS, DIFFICULTIES, hashToken, tokenMatchesHash } from '../sessions/index.js';
import { parseOfflinePayload, type OfflineClaim, type OfflineResultPayload } from './offline-payload.js';

export const MAX_CLOCK_SKEW_MS = 5 * 60_000;
export const DEFAULT_OFFLINE_MODULE_ID: ReplayModuleId = 'function-shooter';

const MAX_NICKNAME_LENGTH = 24;
const MAX_ID_LENGTH = 64;
const MAX_REASON_LENGTH = 200;
const AUTOMATIC_REJECTION_REASON = 'Automatic validation failed';

export type OfflineImportStatus = 'pending' | 'approved' | 'rejected';

export interface OfflineTicket {
  readonly sessionId: string;
  readonly eventId: string | null;
  readonly seed: string;
  readonly token: string;
  readonly engineVersion: string;
  readonly moduleId: ReplayModuleId;
  readonly settings: RoundSettings;
  readonly issuedAtMs: number;
}

export interface ReplayedOutcome {
  readonly status: RoundState['status'];
  readonly reason: string | null;
  readonly elapsedMs: number | null;
  readonly strikes: number;
  readonly scoreMs: number | null;
}

export interface OfflineResultImport {
  readonly importId: string;
  readonly sessionId: string;
  readonly eventId: string | null;
  readonly playerName: string;
  readonly moduleId: string;
  readonly mode: RoundSettings['mode'];
  readonly difficulty: string;
  readonly claimedElapsedMs: number;
  readonly claimedStrikes: number;
  readonly claimedScoreMs: number | null;
  readonly replayedValid: boolean;
  readonly replayed: ReplayedOutcome | null;
  readonly validationErrors: readonly string[];
  readonly status: OfflineImportStatus | 'duplicate';
  readonly reason?: string;
  readonly submittedAtMs: number;
  readonly reviewedAtMs?: number;
}

export type OfflineResultErrorCode = 'INVALID_INPUT' | 'NOT_FOUND' | 'UNAUTHORIZED' | 'CONFLICT';

export class OfflineResultError extends Error {
  constructor(
    readonly code: OfflineResultErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'OfflineResultError';
  }
}

export interface OfflineResultServiceOptions {
  db: Db;
  now?: () => number;
  roundSettings?: Partial<Omit<RoundSettings, 'difficulty'>>;
  events?: EventService;
}

interface TicketRow {
  session_id: string;
  seed: string;
  engine_version: string;
  module_id: ReplayModuleId;
  settings: string;
  token_hash: string;
  nickname: string;
  participant_id: string | null;
  difficulty: Difficulty;
  issued_at_ms: number;
  event_id: number | null;
}

interface ImportRow {
  import_id: string;
  session_id: string;
  status: OfflineImportStatus;
  claimed_elapsed_ms: number;
  claimed_strikes: number;
  claimed_score_ms: number | null;
  replayed_valid: number;
  validation_errors: string;
  replay_result: string | null;
  reason: string | null;
  submitted_at_ms: number;
  reviewed_at_ms: number | null;
}

interface StoredReplay {
  readonly replay: EngineReplay;
  readonly result: ReplayResult;
}

function requireText(value: unknown, field: string, maxLength: number): string {
  if (typeof value !== 'string' || !value.trim() || value.length > maxLength) {
    throw new OfflineResultError('INVALID_INPUT', `${field} must be a non-empty string of at most ${maxLength} characters`);
  }
  return value.trim();
}

function parseModuleId(value: unknown): ReplayModuleId {
  if (value === undefined) return DEFAULT_OFFLINE_MODULE_ID;
  if ((REPLAY_MODULE_IDS as readonly unknown[]).includes(value)) return value as ReplayModuleId;
  throw new OfflineResultError('INVALID_INPUT', `moduleId must be one of ${REPLAY_MODULE_IDS.join(', ')}`);
}

function parseDifficulty(value: unknown): Difficulty {
  if (value === undefined) return 'easy';
  if ((DIFFICULTIES as readonly unknown[]).includes(value)) return value as Difficulty;
  throw new OfflineResultError('INVALID_INPUT', `difficulty must be one of ${DIFFICULTIES.join(', ')}`);
}

function isFinished(status: RoundState['status']): boolean {
  return status === 'solved' || status === 'failed';
}

function toOutcome(result: ReplayResult): ReplayedOutcome {
  return {
    status: result.status,
    reason: result.reason,
    elapsedMs: result.endedAtMs,
    strikes: result.strikes,
    scoreMs: result.scoreMs,
  };
}

function toReplay(ticket: TicketRow, payload: OfflineResultPayload): EngineReplay {
  return {
    format: REPLAY_FORMAT,
    formatVersion: REPLAY_FORMAT_VERSION,
    engineVersion: payload.engineVersion,
    sessionId: ticket.session_id,
    seed: ticket.seed,
    moduleId: ticket.module_id,
    settings: JSON.parse(ticket.settings) as RoundSettings,
    startedAt: payload.startedAt,
    endAtMs: payload.endAtMs,
    actions: payload.actions.map((action, index) => ({
      actionId: `offline-${index + 1}`,
      moduleId: ticket.module_id,
      revision: action.revision,
      atMs: action.atMs,
      payload: action.payload,
    })),
  };
}

function compareClaim(claim: OfflineClaim, result: ReplayResult): string[] {
  const errors: string[] = [];
  if (!isFinished(result.status)) errors.push('ROUND_NOT_FINISHED');
  if (claim.status !== result.status) errors.push('CLAIM_STATUS_MISMATCH');
  if (claim.strikes !== result.strikes) errors.push('CLAIM_STRIKES_MISMATCH');
  if (claim.scoreMs !== result.scoreMs) errors.push('CLAIM_SCORE_MISMATCH');
  if (claim.elapsedMs !== result.endedAtMs) errors.push('CLAIM_TIME_MISMATCH');
  result.actions.forEach((action, index) => {
    if (!action.accepted) errors.push(`ACTION_REJECTED:${index}`);
  });
  return errors;
}

function finishedRoundState(replay: EngineReplay, result: ReplayResult): RoundState {
  const startedAt = replay.startedAt;
  const endedAt = startedAt + (result.endedAtMs ?? 0);
  return {
    status: result.status === 'solved' ? 'solved' : 'failed',
    reason: result.reason ?? 'expired',
    snapshot: result.snapshot,
    strikes: result.strikes,
    actionIds: replay.actions.filter((_, index) => result.actions[index]?.accepted).map((action) => action.actionId),
    solvedModuleIds: result.status === 'solved' ? [replay.moduleId] : [],
    settings: replay.settings,
    startedAt,
    deadline: startedAt + replay.settings.durationMs,
    lastEventAt: endedAt,
    endedAt,
    scoreMs: result.scoreMs ?? 0,
  };
}

export function createOfflineResultService({ db, now = Date.now, roundSettings, events }: OfflineResultServiceOptions) {
  const baseSettings = { ...DEFAULT_ROUND_SETTINGS, ...roundSettings, mode: 'solo' as const };

  const insertTicket = db.prepare(`
    INSERT INTO offline_tickets
      (session_id, seed, engine_version, module_id, settings, token_hash, nickname, participant_id, difficulty, issued_at_ms,
       event_id)
    VALUES
      (@sessionId, @seed, @engineVersion, @moduleId, @settings, @tokenHash, @nickname, @participantId, @difficulty, @issuedAtMs,
       @eventId)
  `);
  const selectTicket = db.prepare('SELECT * FROM offline_tickets WHERE session_id = ?');
  const selectImport = db.prepare('SELECT * FROM offline_imports WHERE import_id = ?');
  const selectImportBySession = db.prepare('SELECT * FROM offline_imports WHERE session_id = ?');
  const selectImports = db.prepare('SELECT * FROM offline_imports ORDER BY submitted_at_ms DESC, import_id');
  const insertImport = db.prepare(`
    INSERT INTO offline_imports
      (import_id, session_id, payload, status, claimed_status, claimed_elapsed_ms, claimed_strikes, claimed_score_ms,
       replayed_valid, validation_errors, replay_result, reason, submitted_at_ms)
    VALUES
      (@importId, @sessionId, @payload, @status, @claimedStatus, @claimedElapsedMs, @claimedStrikes, @claimedScoreMs,
       @replayedValid, @validationErrors, @replayResult, @reason, @submittedAtMs)
  `);
  const updateReview = db.prepare(`
    UPDATE offline_imports SET status = @status, reason = @reason, reviewed_at_ms = @reviewedAtMs WHERE import_id = @importId
  `);
  const insertSession = db.prepare(`
    INSERT INTO sessions
      (session_id, event_id, seed, engine_version, revision, status, state, player_token_hash, participant_id, nickname,
       difficulty)
    VALUES
      (@sessionId, @eventId, @seed, @engineVersion, @revision, @status, @state, @tokenHash, @participantId, @nickname,
       @difficulty)
  `);
  const insertResult = db.prepare(`
    INSERT OR IGNORE INTO results
      (session_id, player_name, outcome, score, time_ms, strikes, solved_modules, difficulty, source)
    VALUES
      (@sessionId, @nickname, @outcome, @score, @timeMs, @strikes, @solvedModules, @difficulty, 'offline')
  `);

  function loadTicket(sessionId: string): TicketRow | undefined {
    return selectTicket.get(sessionId) as TicketRow | undefined;
  }

  function toView(row: ImportRow, status: OfflineResultImport['status'] = row.status): OfflineResultImport {
    const ticket = loadTicket(row.session_id)!;
    const settings = JSON.parse(ticket.settings) as RoundSettings;
    const stored = row.replay_result ? (JSON.parse(row.replay_result) as StoredReplay) : null;
    return {
      importId: row.import_id,
      sessionId: row.session_id,
      eventId: ticket.event_id === null ? null : String(ticket.event_id),
      playerName: ticket.nickname,
      moduleId: ticket.module_id,
      mode: settings.mode,
      difficulty: ticket.difficulty,
      claimedElapsedMs: row.claimed_elapsed_ms,
      claimedStrikes: row.claimed_strikes,
      claimedScoreMs: row.claimed_score_ms,
      replayedValid: row.replayed_valid === 1,
      replayed: stored ? toOutcome(stored.result) : null,
      validationErrors: JSON.parse(row.validation_errors) as string[],
      status,
      ...(row.reason ? { reason: row.reason } : {}),
      submittedAtMs: row.submitted_at_ms,
      ...(row.reviewed_at_ms === null ? {} : { reviewedAtMs: row.reviewed_at_ms }),
    };
  }

  function requireImport(importId: unknown): ImportRow {
    const row = typeof importId === 'string' ? (selectImport.get(importId) as ImportRow | undefined) : undefined;
    if (!row) throw new OfflineResultError('NOT_FOUND', 'Offline result not found');
    return row;
  }

  function resolveTicketEvent(eventId: unknown) {
    if (!events) return undefined;
    if (eventId === undefined || eventId === null || (typeof eventId === 'string' && eventId.trim() === '')) {
      return events.getActive();
    }
    if (typeof eventId !== 'string') {
      throw new OfflineResultError('INVALID_INPUT', 'eventId must be a string');
    }
    let id: number;
    try {
      id = events.resolveStrictEventId(eventId.trim());
    } catch {
      throw new OfflineResultError('NOT_FOUND', 'Event not found');
    }
    const event = events.getById(id);
    if (event.status !== 'active' || !event.settings.acceptingSessions) {
      throw new OfflineResultError('CONFLICT', 'This event is not accepting new rounds right now');
    }
    return event;
  }

  function issueTicket(input: {
    nickname?: unknown;
    participantId?: unknown;
    moduleId?: unknown;
    difficulty?: unknown;
    eventId?: unknown;
  }) {
    const nickname = requireText(input.nickname, 'nickname', MAX_NICKNAME_LENGTH);
    const participantId =
      input.participantId === undefined ? null : requireText(input.participantId, 'participantId', MAX_ID_LENGTH);
    const event = resolveTicketEvent(input.eventId);
    const moduleId = parseModuleId(input.moduleId);
    const difficulty = parseDifficulty(input.difficulty ?? event?.settings.difficulty);
    const ticketSettings: RoundSettings = event ? { ...toRoundSettings(event.settings), difficulty } : { ...baseSettings, difficulty };
    const ticket: OfflineTicket = {
      sessionId: randomUUID(),
      eventId: event ? String(event.id) : null,
      seed: randomUUID(),
      token: createToken(),
      engineVersion: ENGINE_VERSION,
      moduleId,
      settings: ticketSettings,
      issuedAtMs: now(),
    };
    insertTicket.run({
      sessionId: ticket.sessionId,
      seed: ticket.seed,
      engineVersion: ticket.engineVersion,
      moduleId,
      settings: JSON.stringify(ticket.settings),
      tokenHash: hashToken(ticket.token),
      nickname,
      participantId,
      difficulty,
      issuedAtMs: ticket.issuedAtMs,
      eventId: event?.id ?? null,
    });
    return ticket;
  }

  function validate(ticket: TicketRow, payload: OfflineResultPayload, submittedAtMs: number) {
    const errors: string[] = [];
    if (payload.engineVersion !== ticket.engine_version) errors.push('ENGINE_VERSION_MISMATCH');
    if (payload.startedAt < ticket.issued_at_ms - MAX_CLOCK_SKEW_MS) errors.push('STARTED_BEFORE_TICKET');
    if (payload.startedAt + payload.claim.elapsedMs > submittedAtMs + MAX_CLOCK_SKEW_MS) errors.push('FINISHED_IN_FUTURE');
    const replay = toReplay(ticket, payload);
    try {
      const result = runReplay(replay);
      return { errors: [...errors, ...compareClaim(payload.claim, result)], stored: { replay, result } };
    } catch (error) {
      if (!(error instanceof ReplayError)) throw error;
      return { errors: [...errors, `REPLAY_${error.code}`], stored: null };
    }
  }

  function importResult(raw: unknown): { result: OfflineResultImport; duplicate: boolean } {
    const payload = parseOfflinePayload(raw);
    const ticket = loadTicket(payload.sessionId);
    if (!ticket) throw new OfflineResultError('NOT_FOUND', 'No offline ticket was issued for this session');
    if (!tokenMatchesHash(payload.token, ticket.token_hash)) {
      throw new OfflineResultError('UNAUTHORIZED', 'The result token does not match this session');
    }
    const existing = selectImportBySession.get(payload.sessionId) as ImportRow | undefined;
    if (existing) return { result: toView(existing, 'duplicate'), duplicate: true };

    const submittedAtMs = now();
    const { errors, stored } = validate(ticket, payload, submittedAtMs);
    const importId = randomUUID();
    insertImport.run({
      importId,
      sessionId: payload.sessionId,
      payload: String(raw).trim(),
      status: errors.length === 0 ? 'pending' : 'rejected',
      claimedStatus: payload.claim.status,
      claimedElapsedMs: payload.claim.elapsedMs,
      claimedStrikes: payload.claim.strikes,
      claimedScoreMs: payload.claim.scoreMs,
      replayedValid: errors.length === 0 ? 1 : 0,
      validationErrors: JSON.stringify(errors),
      replayResult: stored ? JSON.stringify(stored) : null,
      reason: errors.length === 0 ? null : AUTOMATIC_REJECTION_REASON,
      submittedAtMs,
    });
    return { result: toView(requireImport(importId)), duplicate: false };
  }

  function list(): OfflineResultImport[] {
    return (selectImports.all() as ImportRow[]).map((row) => toView(row));
  }

  function approve(importId: unknown): OfflineResultImport {
    return withTransaction(db, () => {
      const row = requireImport(importId);
      if (row.status === 'approved') throw new OfflineResultError('CONFLICT', 'Offline result is already approved');
      const stored = row.replay_result ? (JSON.parse(row.replay_result) as StoredReplay) : null;
      if (!stored || !isFinished(stored.result.status)) {
        throw new OfflineResultError('CONFLICT', 'Only a replay that reached a finished round can be approved');
      }
      const ticket = loadTicket(row.session_id)!;
      const { replay, result } = stored;
      const round = finishedRoundState(replay, result);
      insertSession.run({
        sessionId: ticket.session_id,
        eventId: ticket.event_id,
        seed: ticket.seed,
        engineVersion: replay.engineVersion,
        revision: result.revision,
        status: result.status === 'solved' ? 'won' : 'lost',
        state: JSON.stringify({ round, placements: [{ instanceId: `${replay.moduleId}-0`, moduleId: replay.moduleId, face: 'front', slot: 0 }] }),
        tokenHash: ticket.token_hash,
        participantId: ticket.participant_id,
        nickname: ticket.nickname,
        difficulty: ticket.difficulty,
      });
      insertResult.run({
        sessionId: ticket.session_id,
        nickname: ticket.nickname,
        outcome: result.status === 'solved' ? 'won' : 'lost',
        score: result.scoreMs ?? 0,
        timeMs: result.endedAtMs ?? 0,
        strikes: result.strikes,
        solvedModules: result.status === 'solved' ? 1 : 0,
        difficulty: ticket.difficulty,
      });
      updateReview.run({ importId: row.import_id, status: 'approved', reason: row.reason, reviewedAtMs: now() });
      return toView(requireImport(row.import_id));
    });
  }

  function reject(importId: unknown, reason: unknown): OfflineResultImport {
    const text = requireText(reason, 'reason', MAX_REASON_LENGTH);
    return withTransaction(db, () => {
      const row = requireImport(importId);
      if (row.status === 'approved') throw new OfflineResultError('CONFLICT', 'An approved result cannot be rejected');
      updateReview.run({ importId: row.import_id, status: 'rejected', reason: text, reviewedAtMs: now() });
      return toView(requireImport(row.import_id));
    });
  }

  return { issueTicket, importResult, list, approve, reject };
}

export type OfflineResultService = ReturnType<typeof createOfflineResultService>;
