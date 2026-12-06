import type { SessionView } from '../round/session-api.js';

export const SPECTATOR_SESSIONS_PATH = '/api/spectator/sessions';
export const DEFAULT_STRIKE_PENALTY_MS = 15_000;

export type RoundResultOutcome = 'defused' | 'exploded' | 'in-progress';

export interface RoundResultSummary {
  readonly sessionId: string;
  readonly eventId: string | null;
  readonly nickname: string;
  readonly attempt: number | null;
  readonly outcome: RoundResultOutcome;
  readonly scoreMs: number | null;
  readonly timeMs: number | null;
  readonly strikes: number;
  readonly strikePenaltyMs: number;
  readonly solvedCount: number;
  readonly totalCount: number;
}

export class RoundResultError extends Error {
  constructor(
    readonly notFound: boolean,
    message: string,
  ) {
    super(message);
    this.name = 'RoundResultError';
  }
}

function toOutcome(status: SessionView['status']): RoundResultOutcome {
  if (status === 'solved') return 'defused';
  if (status === 'failed' || status === 'abandoned') return 'exploded';
  return 'in-progress';
}

function strikePenaltyFrom(scoreMs: number | null, timeMs: number | null, strikes: number): number {
  if (scoreMs === null || timeMs === null || strikes <= 0) return DEFAULT_STRIKE_PENALTY_MS;
  return Math.max(0, Math.round((scoreMs - timeMs) / strikes));
}

export function toRoundResultSummary(session: SessionView): RoundResultSummary {
  const outcome = toOutcome(session.status);
  const timeMs = session.startedAtMs !== null && session.endedAtMs !== null ? session.endedAtMs - session.startedAtMs : null;
  const scoreMs = outcome === 'defused' ? session.scoreMs : null;
  return {
    sessionId: session.sessionId,
    eventId: session.eventId ?? null,
    nickname: session.nickname,
    attempt: session.attempt ?? null,
    outcome,
    scoreMs,
    timeMs,
    strikes: session.strikes,
    strikePenaltyMs: strikePenaltyFrom(scoreMs, timeMs, session.strikes),
    solvedCount: session.solvedModuleIds.length,
    totalCount: new Set(session.modules.map((module) => module.moduleId)).size,
  };
}

export async function fetchRoundResult(
  sessionId: string,
  fetchImpl: typeof fetch = globalThis.fetch.bind(globalThis),
): Promise<RoundResultSummary> {
  let response: Response;
  try {
    response = await fetchImpl(`${SPECTATOR_SESSIONS_PATH}/${encodeURIComponent(sessionId)}`);
  } catch {
    throw new RoundResultError(false, 'The booth server could not be reached.');
  }
  if (response.status === 404) {
    throw new RoundResultError(true, 'This round could not be found.');
  }
  const body = (await response.json().catch(() => undefined)) as { session?: SessionView } | undefined;
  if (!response.ok || !body?.session) {
    throw new RoundResultError(false, `The booth server answered with status ${response.status}.`);
  }
  return toRoundResultSummary(body.session);
}

export function formatStrikeCount(strikes: number): string {
  return `${strikes} ${strikes === 1 ? 'strike' : 'strikes'}`;
}

export function formatPenaltySeconds(penaltyMs: number): string {
  const seconds = penaltyMs / 1000;
  return Number.isInteger(seconds) ? String(seconds) : seconds.toFixed(1);
}

export function formatWallClock(date: Date): string {
  return [date.getHours(), date.getMinutes(), date.getSeconds()].map((part) => String(part).padStart(2, '0')).join(':');
}
