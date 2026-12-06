import { BoothError } from '../booth-error.js';
import type { Db } from '../database/index.js';
import { EVENT_DIFFICULTIES, type EventService } from '../events/index.js';

export const DEFAULT_LEADERBOARD_LIMIT = 20;
export const MAX_LEADERBOARD_LIMIT = 100;

export interface LeaderboardEntry {
  readonly rank: number;
  readonly resultId: string;
  readonly sessionId: string;
  readonly eventId: string;
  readonly playerName: string;
  readonly attempt: number;
  readonly mode: 'solo';
  readonly difficulty: string;
  readonly outcome: 'solved' | 'failed';
  readonly solvedModules: number;
  readonly totalModules: number;
  readonly elapsedMs: number;
  readonly strikes: number;
  readonly penaltyMs: number;
  readonly scoreMs: number;
  readonly source: 'online' | 'offline-qr';
  readonly completedAtMs: number;
}

export interface EventStats {
  readonly eventId: string;
  readonly totalRounds: number;
  readonly solvedRounds: number;
  readonly failedRounds: number;
  readonly abandonedRounds: number;
  readonly successRate: number;
  readonly averageCompletionMs: number | null;
  readonly uniqueParticipants: number;
  readonly repeatPlays: number;
  readonly pendingOfflineResults: number;
  readonly claimsIssued: number;
  readonly claimsHandedOver: number;
  readonly stockSummary: readonly {
    readonly rewardId: string;
    readonly name: string;
    readonly initialStock: number;
    readonly remainingStock: number;
  }[];
}

export interface LeaderboardServiceOptions {
  db: Db;
  events: EventService;
}

interface ResultRow {
  id: number;
  session_id: string;
  event_id: number;
  session_state: string | null;
  player_name: string | null;
  attempt: number | null;
  outcome: 'won' | 'lost' | 'abandoned';
  score: number;
  time_ms: number;
  strikes: number;
  solved_modules: number;
  difficulty: string | null;
  source: 'online' | 'offline';
  created_at: string;
  reward_name: string | null;
  claimed_at_ms: number | null;
  has_claim: number;
}

const RESULT_COLUMNS = `
  SELECT r.id, r.session_id, s.event_id, s.state AS session_state, r.player_name, s.attempt, r.outcome, r.score, r.time_ms,
         r.strikes, r.solved_modules, r.difficulty, r.source, r.created_at, rw.name AS reward_name, c.claimed_at_ms,
         c.id IS NOT NULL AS has_claim
  FROM results r
  JOIN sessions s ON s.session_id = r.session_id
  LEFT JOIN claims c ON c.session_id = r.session_id
  LEFT JOIN rewards rw ON rw.id = c.reward_id
`;
const FIRST_ATTEMPT = 'COALESCE(s.attempt, 1) = 1';
const RANK_ORDER = 'r.score ASC, r.strikes ASC, r.created_at ASC, r.session_id ASC';
const LEADERBOARD_ORDER =
  "CASE WHEN r.outcome = 'won' THEN 0 ELSE 1 END ASC, CASE WHEN r.outcome = 'won' THEN r.score ELSE -r.solved_modules END ASC, r.strikes ASC, r.created_at ASC, r.session_id ASC";
const CSV_COLUMNS = [
  'rank',
  'completedAt',
  'sessionId',
  'playerName',
  'attempt',
  'difficulty',
  'outcome',
  'elapsedMs',
  'strikes',
  'scoreMs',
  'source',
  'reward',
  'claimStatus',
] as const;

function parseLimit(value: unknown): number {
  if (value === undefined || value === '') return DEFAULT_LEADERBOARD_LIMIT;
  const limit = typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : NaN;
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > MAX_LEADERBOARD_LIMIT) {
    throw new BoothError('INVALID_INPUT', `limit must be between 1 and ${MAX_LEADERBOARD_LIMIT}`);
  }
  return limit;
}

function parseDifficulty(value: unknown): string | null {
  if (value === undefined || value === '') return null;
  if (!(EVENT_DIFFICULTIES as readonly unknown[]).includes(value)) {
    throw new BoothError('INVALID_INPUT', `difficulty must be one of ${EVENT_DIFFICULTIES.join(', ')}`);
  }
  return value as string;
}

function parseMode(value: unknown): void {
  if (value !== undefined && value !== '' && value !== 'solo') {
    throw new BoothError('INVALID_INPUT', 'mode must be solo');
  }
}

function completedAtMs(row: ResultRow): number {
  return Date.parse(row.created_at.endsWith('Z') ? row.created_at : `${row.created_at}Z`);
}

function readTotalModules(sessionState: string | null, solvedModules: number): number {
  if (!sessionState) return solvedModules;
  try {
    const parsed = JSON.parse(sessionState) as {
      placements?: readonly unknown[];
      round?: { snapshot?: { modules?: readonly unknown[] } };
    };
    const count = parsed.placements?.length ?? parsed.round?.snapshot?.modules?.length;
    return typeof count === 'number' && count > 0 ? Math.max(count, solvedModules) : solvedModules;
  } catch {
    return solvedModules;
  }
}

function toEntry(row: ResultRow, rank: number): LeaderboardEntry {
  return {
    rank,
    resultId: String(row.id),
    sessionId: row.session_id,
    eventId: String(row.event_id),
    playerName: row.player_name ?? '',
    attempt: row.attempt ?? 1,
    mode: 'solo',
    difficulty: row.difficulty ?? 'easy',
    outcome: row.outcome === 'won' ? 'solved' : 'failed',
    solvedModules: row.solved_modules,
    totalModules: readTotalModules(row.session_state, row.solved_modules),
    elapsedMs: row.time_ms,
    strikes: row.strikes,
    penaltyMs: Math.max(0, row.score - row.time_ms),
    scoreMs: row.score,
    source: row.source === 'offline' ? 'offline-qr' : 'online',
    completedAtMs: completedAtMs(row),
  };
}

function csvCell(value: string | number): string {
  const raw = String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

export function createLeaderboardService({ db, events }: LeaderboardServiceOptions) {
  const selectSolved = db.prepare(`${RESULT_COLUMNS} WHERE s.event_id = ? AND r.outcome = 'won' AND ${FIRST_ATTEMPT} ORDER BY ${RANK_ORDER}`);
  const selectCompletedByDifficulty = db.prepare(
    `${RESULT_COLUMNS} WHERE s.event_id = ? AND r.outcome IN ('won', 'lost') AND r.difficulty = ? AND ${FIRST_ATTEMPT} ORDER BY ${LEADERBOARD_ORDER} LIMIT ?`,
  );
  const selectCompletedLimited = db.prepare(
    `${RESULT_COLUMNS} WHERE s.event_id = ? AND r.outcome IN ('won', 'lost') AND ${FIRST_ATTEMPT} ORDER BY ${LEADERBOARD_ORDER} LIMIT ?`,
  );
  const selectAllResults = db.prepare(`${RESULT_COLUMNS} WHERE s.event_id = ? ORDER BY r.created_at ASC, r.id ASC`);
  const selectRoundCounts = db.prepare(`
    SELECT
      COUNT(r.id) AS total,
      COALESCE(SUM(r.outcome = 'won'), 0) AS solved,
      COALESCE(SUM(r.outcome = 'lost'), 0) AS failed,
      AVG(CASE WHEN r.outcome = 'won' THEN r.time_ms END) AS average_completion_ms,
      COALESCE(SUM(COALESCE(s.attempt, 1) = 1), 0) AS unique_participants
    FROM results r JOIN sessions s ON s.session_id = r.session_id
    WHERE s.event_id = ?
  `);
  const countAbandoned = db.prepare("SELECT COUNT(*) AS count FROM sessions WHERE event_id = ? AND status = 'abandoned'");
  const countPendingOffline = db.prepare(`
    SELECT COUNT(*) AS count FROM offline_imports i JOIN offline_tickets t ON t.session_id = i.session_id
    WHERE t.event_id = ? AND i.status = 'pending'
  `);
  const countClaims = db.prepare(`
    SELECT COUNT(*) AS issued, COALESCE(SUM(claimed_at_ms IS NOT NULL), 0) AS handed_over FROM claims WHERE event_id = ?
  `);
  const selectStock = db.prepare('SELECT id, name, initial_stock, stock FROM rewards WHERE event_id = ? ORDER BY id');

  function leaderboard(query: { eventId?: unknown; mode?: unknown; difficulty?: unknown; limit?: unknown }) {
    parseMode(query.mode);
    const eventId = events.resolveEventId(query.eventId);
    const difficulty = parseDifficulty(query.difficulty);
    const limit = parseLimit(query.limit);
    const rows = (
      difficulty === null
        ? selectCompletedLimited.all(eventId, limit)
        : selectCompletedByDifficulty.all(eventId, difficulty, limit)
    ) as ResultRow[];
    return { eventId: String(eventId), entries: rows.map((row, index) => toEntry(row, index + 1)) };
  }

  function stats(eventIdInput?: unknown): EventStats {
    const eventId = events.resolveEventId(eventIdInput);
    const rounds = selectRoundCounts.get(eventId) as {
      total: number;
      solved: number;
      failed: number;
      average_completion_ms: number | null;
      unique_participants: number;
    };
    const claims = countClaims.get(eventId) as { issued: number; handed_over: number };
    return {
      eventId: String(eventId),
      totalRounds: rounds.total,
      solvedRounds: rounds.solved,
      failedRounds: rounds.failed,
      abandonedRounds: (countAbandoned.get(eventId) as { count: number }).count,
      successRate: rounds.total === 0 ? 0 : rounds.solved / rounds.total,
      averageCompletionMs: rounds.average_completion_ms === null ? null : Math.round(rounds.average_completion_ms),
      uniqueParticipants: rounds.unique_participants,
      repeatPlays: rounds.total - rounds.unique_participants,
      pendingOfflineResults: (countPendingOffline.get(eventId) as { count: number }).count,
      claimsIssued: claims.issued,
      claimsHandedOver: claims.handed_over,
      stockSummary: (
        selectStock.all(eventId) as { id: number; name: string; initial_stock: number; stock: number }[]
      ).map((row) => ({
        rewardId: String(row.id),
        name: row.name,
        initialStock: row.initial_stock,
        remainingStock: row.stock,
      })),
    };
  }

  function exportCsv(eventIdInput?: unknown): string {
    const eventId = events.resolveEventId(eventIdInput);
    const ranks = new Map(
      (selectSolved.all(eventId) as ResultRow[]).map((row, index) => [row.id, index + 1] as const),
    );
    const lines = (selectAllResults.all(eventId) as ResultRow[]).map((row) => {
      const entry = toEntry(row, ranks.get(row.id) ?? 0);
      const claimStatus = row.has_claim ? (row.claimed_at_ms === null ? 'eligible' : 'claimed') : '';
      return [
        ranks.get(row.id) ?? '',
        new Date(entry.completedAtMs).toISOString(),
        entry.sessionId,
        entry.playerName,
        entry.attempt,
        entry.difficulty,
        row.outcome === 'won' ? 'solved' : 'failed',
        entry.elapsedMs,
        entry.strikes,
        entry.scoreMs,
        entry.source,
        row.reward_name ?? '',
        claimStatus,
      ]
        .map(csvCell)
        .join(',');
    });
    return [CSV_COLUMNS.join(','), ...lines].join('\r\n') + '\r\n';
  }

  return { leaderboard, stats, exportCsv };
}

export type LeaderboardService = ReturnType<typeof createLeaderboardService>;
