export const PLAYER_PATHS = {
  start: '/',
  setup: '/play',
  join: '/join',
  game: '/game',
  result: '/result',
} as const;

export function buildResultPath(sessionId: string): string {
  return `${PLAYER_PATHS.result}/${encodeURIComponent(sessionId)}`;
}

export const LOBBY_PARTICIPANT_PARAM = 'participant';

export function buildJoinPath(joinCode: string): string {
  return `${PLAYER_PATHS.join}/${encodeURIComponent(joinCode)}`;
}

export function buildLobbyPath(sessionId: string, participantId: string): string {
  const query = new URLSearchParams({ [LOBBY_PARTICIPANT_PARAM]: participantId });
  return `/lobby/${encodeURIComponent(sessionId)}?${query.toString()}`;
}

export const OFFLINE_MODULE_PARAM = 'offlineModule';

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
