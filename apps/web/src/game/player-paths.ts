export const PLAYER_PATHS = {
  start: '/',
  setup: '/play',
  join: '/join',
  game: '/game',
  result: '/result',
} as const;

export const EVENT_ID_PARAM = 'eventId';
export const LOBBY_PARTICIPANT_PARAM = 'participant';
export const OFFLINE_MODULE_PARAM = 'offlineModule';

export function parseEventIdParam(value: string | null | undefined): string | null {
  const trimmed = value?.trim() ?? '';
  return /^\d+$/.test(trimmed) ? trimmed : null;
}

export function buildEventPath(
  pathname: string,
  eventId: string,
  extraParams?: Readonly<Record<string, string | null | undefined>>,
): string {
  const query = new URLSearchParams();
  if (extraParams) {
    for (const [key, value] of Object.entries(extraParams)) {
      if (value !== null && value !== undefined && value !== '') {
        query.set(key, value);
      }
    }
  }
  query.set(EVENT_ID_PARAM, eventId);
  return `${pathname}?${query.toString()}`;
}

export function buildResultPath(sessionId: string, eventId?: string | null): string {
  const base = `${PLAYER_PATHS.result}/${encodeURIComponent(sessionId)}`;
  return eventId ? buildEventPath(base, eventId) : base;
}

export function buildEventPlayPath(eventId: string): string {
  return buildEventPath(PLAYER_PATHS.setup, eventId);
}

export function buildJoinPath(joinCode: string, eventId?: string): string {
  const base = `${PLAYER_PATHS.join}/${encodeURIComponent(joinCode)}`;
  return eventId ? buildEventPath(base, eventId) : base;
}

export function buildLobbyPath(sessionId: string, participantId: string, eventId?: string): string {
  const base = `/lobby/${encodeURIComponent(sessionId)}`;
  if (eventId) {
    return buildEventPath(base, eventId, { [LOBBY_PARTICIPANT_PARAM]: participantId });
  }
  const query = new URLSearchParams({ [LOBBY_PARTICIPANT_PARAM]: participantId });
  return `${base}?${query.toString()}`;
}

export interface GameNavigationState {
  readonly fresh: boolean;
  readonly nickname: string | null;
}

export function readGameNavigationState(value: unknown): GameNavigationState {
  if (typeof value !== 'object' || value === null) {
    return { fresh: false, nickname: null };
  }
  const { fresh, nickname } = value as Record<string, unknown>;
  return { fresh: fresh === true, nickname: typeof nickname === 'string' && nickname.trim() ? nickname.trim() : null };
}
