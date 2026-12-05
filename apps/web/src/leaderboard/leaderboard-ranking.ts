import type { LeaderboardEntry } from '../admin/booth-contract';

export function formatScoreSeconds(scoreMs: number): string {
  const clampedMs = Math.max(0, Math.round(scoreMs));
  return `${(clampedMs / 1000).toFixed(3)} s`;
}

export function compareLeaderboardEntries(a: LeaderboardEntry, b: LeaderboardEntry): number {
  if (a.outcome !== b.outcome) {
    return a.outcome === 'solved' ? -1 : 1;
  }

  if (a.outcome === 'solved') {
    if (a.scoreMs !== b.scoreMs) {
      return a.scoreMs - b.scoreMs;
    }
  } else {
    if (a.solvedModules !== b.solvedModules) {
      return b.solvedModules - a.solvedModules;
    }
    if (a.strikes !== b.strikes) {
      return a.strikes - b.strikes;
    }
  }

  if (a.completedAtMs !== b.completedAtMs) {
    return a.completedAtMs - b.completedAtMs;
  }

  return a.sessionId.localeCompare(b.sessionId);
}

export function areLeaderboardEntriesTied(a: LeaderboardEntry, b: LeaderboardEntry): boolean {
  if (a.outcome !== b.outcome) {
    return false;
  }
  if (a.outcome === 'solved') {
    return a.scoreMs === b.scoreMs;
  }
  return a.solvedModules === b.solvedModules && a.strikes === b.strikes;
}

export function rankLeaderboardEntries(entries: readonly LeaderboardEntry[]): LeaderboardEntry[] {
  const sorted = [...entries].sort(compareLeaderboardEntries);
  const ranked: LeaderboardEntry[] = [];

  for (let index = 0; index < sorted.length; index += 1) {
    const current = sorted[index]!;
    const previous = index > 0 ? ranked[index - 1] : undefined;
    const rank = previous && areLeaderboardEntriesTied(previous, current) ? previous.rank : index + 1;
    ranked.push({ ...current, rank });
  }

  return ranked;
}
