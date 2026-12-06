import type {
  DifficultyLevel,
  LeaderboardEntry,
  SpectatorListener,
  SpectatorModuleEvent,
  SpectatorSessionSummary,
  SpectatorSnapshot,
} from '../admin/booth-contract';
import { buildEventPlayPath } from '../game/player-paths';

export interface ServerSpectatorSession {
  readonly sessionId: string;
  readonly eventId?: string | null;
  readonly nickname: string;
  readonly difficulty: string;
  readonly status: 'waiting' | 'playing' | 'solved' | 'failed' | 'abandoned';
  readonly serverTimeMs?: number;
  readonly startedAtMs: number | null;
  readonly deadlineAtMs: number | null;
  readonly endedAtMs?: number | null;
  readonly scoreMs?: number | null;
  readonly reason?: string | null;
  readonly solvedModuleIds: readonly string[];
  readonly modules: readonly unknown[];
  readonly strikes: number;
  readonly maxStrikes: number;
  readonly revision: number;
}

export interface LiveSpectatorFetchOptions {
  readonly selectedSessionId?: string | null;
  readonly eventId?: string;
  readonly eventName?: string;
  readonly topRecord?: LeaderboardEntry | null;
  readonly recentModuleEvents?: readonly SpectatorModuleEvent[];
  readonly apiBaseUrl?: string;
  readonly fetchImpl?: typeof fetch;
}

export interface PollLiveSpectatorOptions {
  readonly intervalMs?: number;
  readonly selectedSessionId?: string | null;
  readonly eventName?: string;
  readonly eventId?: string;
  readonly apiBaseUrl?: string;
  readonly fetchImpl?: typeof fetch;
  readonly getSelectedSessionId?: () => string | null | undefined;
  readonly getEventName?: () => string;
  readonly getEventId?: () => string;
  readonly getTopRecord?: () => LeaderboardEntry | null;
}

const MAX_RECENT_EVENTS = 12;

export function mapServerDifficulty(raw: string): DifficultyLevel {
  if (raw === 'easy' || raw === 'normal' || raw === 'hard') {
    return raw;
  }
  if (raw === 'medium') {
    return 'normal';
  }
  return 'normal';
}

export function mapServerSessionToSummary(
  session: ServerSpectatorSession,
  eventId = 'live-server',
): SpectatorSessionSummary {
  const status = session.status === 'abandoned' ? 'failed' : session.status;
  const fallbackNow = session.serverTimeMs ?? Date.now();
  return {
    sessionId: session.sessionId,
    eventId,
    playerName: session.nickname,
    mode: 'solo',
    difficulty: mapServerDifficulty(session.difficulty),
    status,
    startedAtMs: session.startedAtMs ?? fallbackNow,
    deadlineAtMs: session.deadlineAtMs ?? fallbackNow,
    solvedModules: session.solvedModuleIds.length,
    totalModules: session.modules.length,
    strikes: session.strikes,
    maxStrikes: session.maxStrikes,
    revision: session.revision,
  };
}

export function diffSpectatorSessions(
  previous: readonly SpectatorSessionSummary[],
  next: readonly SpectatorSessionSummary[],
  timestampMs: number,
): SpectatorModuleEvent[] {
  const previousById = new Map(previous.map((session) => [session.sessionId, session]));
  const events: SpectatorModuleEvent[] = [];

  for (const session of next) {
    const prior = previousById.get(session.sessionId);
    if (!prior) {
      continue;
    }

    if (session.solvedModules > prior.solvedModules) {
      events.push({
        eventId: `${session.sessionId}-r${session.revision}-solved-${session.solvedModules}`,
        sessionId: session.sessionId,
        instanceId: `module-${session.solvedModules}`,
        moduleType: 'module',
        summary: `${session.playerName} defused module ${session.solvedModules}/${session.totalModules}`,
        outcome: 'solved',
        timestampMs,
      });
    }

    if (session.strikes > prior.strikes) {
      events.push({
        eventId: `${session.sessionId}-r${session.revision}-strike-${session.strikes}`,
        sessionId: session.sessionId,
        instanceId: `strike-${session.strikes}`,
        moduleType: 'strike',
        summary: `${session.playerName} took strike ${session.strikes}/${session.maxStrikes}`,
        outcome: 'miss',
        timestampMs,
      });
    }
  }

  return events;
}

function selectFeaturedSession(
  sessions: readonly SpectatorSessionSummary[],
  selectedSessionId?: string | null,
): SpectatorSessionSummary | null {
  if (selectedSessionId) {
    const matched = sessions.find((session) => session.sessionId === selectedSessionId);
    if (matched) {
      return matched;
    }
  }
  const activePlaying = sessions.find((session) => session.status === 'playing');
  return activePlaying ?? sessions[0] ?? null;
}

function resolveServerTimeMs(rawSessions: readonly ServerSpectatorSession[]): number {
  let latest = 0;
  for (const session of rawSessions) {
    if (typeof session.serverTimeMs === 'number' && session.serverTimeMs > latest) {
      latest = session.serverTimeMs;
    }
  }
  return latest > 0 ? latest : Date.now();
}

export async function fetchLiveSessionById(
  sessionId: string,
  options: { readonly eventId?: string; readonly apiBaseUrl?: string; readonly fetchImpl?: typeof fetch } = {},
): Promise<SpectatorSessionSummary> {
  const fetcher = options.fetchImpl ?? fetch;
  const baseUrl = options.apiBaseUrl ?? '';
  const response = await fetcher(`${baseUrl}/api/spectator/sessions/${encodeURIComponent(sessionId)}`);
  if (!response.ok) {
    throw new Error(`Spectator session lookup returned HTTP ${response.status}`);
  }
  const payload = (await response.json()) as { session?: ServerSpectatorSession };
  if (!payload.session) {
    throw new Error(`Spectator session ${sessionId} not found`);
  }
  return mapServerSessionToSummary(payload.session, options.eventId ?? 'live-server');
}

export async function fetchLiveSpectatorSnapshot(
  selectedOrOptions?: string | LiveSpectatorFetchOptions,
  eventNameFallback = 'Code or Explode',
): Promise<SpectatorSnapshot> {
  const options: LiveSpectatorFetchOptions =
    typeof selectedOrOptions === 'string' || selectedOrOptions === undefined
      ? { selectedSessionId: selectedOrOptions, eventName: eventNameFallback }
      : selectedOrOptions;

  const fetcher = options.fetchImpl ?? fetch;
  const baseUrl = options.apiBaseUrl ?? '';
  const eventId = options.eventId ?? 'live-server';
  const eventName = options.eventName ?? 'Code or Explode';
  const eventQuery =
    options.eventId && options.eventId !== 'live-server'
      ? `?eventId=${encodeURIComponent(options.eventId)}`
      : '';

  const response = await fetcher(`${baseUrl}/api/spectator/sessions${eventQuery}`);
  if (!response.ok) {
    throw new Error(`Spectator feed returned HTTP ${response.status}`);
  }

  const payload = (await response.json()) as { sessions?: readonly ServerSpectatorSession[] };
  const rawSessions = payload.sessions ?? [];
  const serverTimeMs = resolveServerTimeMs(rawSessions);
  const sessions = rawSessions.map((session) => mapServerSessionToSummary(session, session.eventId ?? eventId));
  const featured =
    options.selectedSessionId === null
      ? null
      : selectFeaturedSession(sessions, options.selectedSessionId);

  return {
    eventId,
    eventName,
    joinPath: options.eventId && options.eventId !== 'live-server' ? buildEventPlayPath(options.eventId) : '',
    serverTimeMs,
    connectionState: 'live',
    featuredSessionId: featured?.sessionId ?? null,
    featuredSession: featured,
    activeSessions: sessions,
    recentModuleEvents: options.recentModuleEvents ?? [],
    topRecord: options.topRecord ?? null,
  };
}

export function pollLiveSpectator(
  listener: SpectatorListener,
  options: PollLiveSpectatorOptions = {},
): () => void {
  const intervalMs = options.intervalMs ?? 1500;
  let lastGoodSnapshot: SpectatorSnapshot | null = null;
  let recentModuleEvents: SpectatorModuleEvent[] = [];
  let inFlight = false;
  let stopped = false;

  const tick = async () => {
    if (inFlight || stopped) {
      return;
    }
    inFlight = true;
    try {
      const selectedSessionId = options.getSelectedSessionId
        ? options.getSelectedSessionId()
        : options.selectedSessionId;
      const eventName = options.getEventName ? options.getEventName() : options.eventName;
      const eventId = options.getEventId ? options.getEventId() : options.eventId;
      const topRecord = options.getTopRecord ? options.getTopRecord() : null;

      const fetched = await fetchLiveSpectatorSnapshot({
        selectedSessionId,
        eventName,
        eventId,
        topRecord,
        apiBaseUrl: options.apiBaseUrl,
        fetchImpl: options.fetchImpl,
      });

      if (stopped) {
        return;
      }

      if (lastGoodSnapshot) {
        const diffEvents = diffSpectatorSessions(
          lastGoodSnapshot.activeSessions,
          fetched.activeSessions,
          fetched.serverTimeMs,
        );
        if (diffEvents.length > 0) {
          recentModuleEvents = [...diffEvents, ...recentModuleEvents].slice(0, MAX_RECENT_EVENTS);
        }
      }

      const next: SpectatorSnapshot = {
        ...fetched,
        recentModuleEvents,
      };
      lastGoodSnapshot = next;
      listener(next);
    } catch {
      if (!stopped && lastGoodSnapshot) {
        listener({ ...lastGoodSnapshot, connectionState: 'offline' });
      }
    } finally {
      inFlight = false;
    }
  };

  void tick();
  const handle = window.setInterval(() => void tick(), intervalMs);
  return () => {
    stopped = true;
    window.clearInterval(handle);
  };
}
