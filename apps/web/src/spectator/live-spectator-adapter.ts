import type {
  DifficultyLevel,
  SpectatorListener,
  SpectatorSessionSummary,
  SpectatorSnapshot,
} from '../admin/booth-contract';

interface ServerSpectatorSession {
  readonly sessionId: string;
  readonly nickname: string;
  readonly difficulty: string;
  readonly status: 'waiting' | 'playing' | 'solved' | 'failed' | 'abandoned';
  readonly startedAtMs: number | null;
  readonly deadlineAtMs: number | null;
  readonly solvedModuleIds: readonly string[];
  readonly modules: readonly unknown[];
  readonly strikes: number;
  readonly maxStrikes: number;
  readonly revision: number;
}

function mapDifficulty(raw: string): DifficultyLevel {
  if (raw === 'easy' || raw === 'normal' || raw === 'hard') {
    return raw;
  }
  return 'normal';
}

export function mapServerSessionToSummary(session: ServerSpectatorSession): SpectatorSessionSummary {
  const status = session.status === 'abandoned' ? 'failed' : session.status;
  return {
    sessionId: session.sessionId,
    eventId: 'live-server',
    playerName: session.nickname,
    mode: 'solo',
    difficulty: mapDifficulty(session.difficulty),
    status,
    startedAtMs: session.startedAtMs ?? Date.now(),
    deadlineAtMs: session.deadlineAtMs ?? Date.now(),
    solvedModules: session.solvedModuleIds.length,
    totalModules: session.modules.length,
    strikes: session.strikes,
    maxStrikes: session.maxStrikes,
    revision: session.revision,
  };
}

export async function fetchLiveSpectatorSnapshot(
  selectedSessionId?: string,
  eventName = 'Code or Explode',
): Promise<SpectatorSnapshot> {
  const response = await fetch('/api/spectator/sessions');
  if (!response.ok) {
    throw new Error(`Spectator feed returned HTTP ${response.status}`);
  }
  const payload = (await response.json()) as { sessions?: readonly ServerSpectatorSession[] };
  const sessions = (payload.sessions ?? []).map(mapServerSessionToSummary);
  const featured =
    sessions.find((session) => session.sessionId === selectedSessionId) ?? sessions[0] ?? null;

  return {
    eventId: 'live-server',
    eventName,
    joinPath: '/play',
    serverTimeMs: Date.now(),
    connectionState: 'live',
    featuredSessionId: featured?.sessionId ?? null,
    featuredSession: featured,
    activeSessions: sessions,
    recentModuleEvents: [],
    topRecord: null,
  };
}

export function pollLiveSpectator(
  listener: SpectatorListener,
  options: { intervalMs?: number; selectedSessionId?: string; eventName?: string } = {},
): () => void {
  const intervalMs = options.intervalMs ?? 2000;
  let lastGoodSnapshot: SpectatorSnapshot | null = null;

  const tick = async () => {
    try {
      const next = await fetchLiveSpectatorSnapshot(options.selectedSessionId, options.eventName);
      lastGoodSnapshot = next;
      listener(next);
    } catch {
      if (lastGoodSnapshot) {
        listener({ ...lastGoodSnapshot, connectionState: 'offline' });
      }
    }
  };

  void tick();
  const handle = window.setInterval(() => void tick(), intervalMs);
  return () => window.clearInterval(handle);
}
