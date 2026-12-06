export function readEventIdFromLocation(): string | undefined {
  if (typeof window === 'undefined') {
    return undefined;
  }
  const params = new URLSearchParams(window.location.search);
  const raw = params.get('eventId') ?? params.get('event');
  const trimmed = raw?.trim();
  return trimmed ? trimmed : undefined;
}

export function writeEventIdToLocation(eventId: string | undefined): void {
  if (typeof window === 'undefined') {
    return;
  }
  const url = new URL(window.location.href);
  url.searchParams.delete('event');
  if (eventId) {
    url.searchParams.set('eventId', eventId);
  } else {
    url.searchParams.delete('eventId');
  }
  window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
}

export function buildSpectatorEventPath(eventId: string): string {
  return `/spectator?eventId=${encodeURIComponent(eventId)}`;
}

export function buildLeaderboardEventPath(eventId: string): string {
  return `/leaderboard?eventId=${encodeURIComponent(eventId)}`;
}
