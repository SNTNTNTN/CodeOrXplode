export const PLAYER_PATHS = {
  start: '/',
  setup: '/play',
  join: '/join',
  game: '/game',
} as const;

export const LOBBY_PARTICIPANT_PARAM = 'participant';

export function buildJoinPath(joinCode: string): string {
  return `${PLAYER_PATHS.join}/${encodeURIComponent(joinCode)}`;
}

export function buildLobbyPath(sessionId: string, participantId: string): string {
  const query = new URLSearchParams({ [LOBBY_PARTICIPANT_PARAM]: participantId });
  return `/lobby/${encodeURIComponent(sessionId)}?${query.toString()}`;
}
