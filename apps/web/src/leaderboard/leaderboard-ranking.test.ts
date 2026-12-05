import { describe, expect, it } from 'vitest';
import type { LeaderboardEntry } from '../admin/booth-contract';
import {
  areLeaderboardEntriesTied,
  formatScoreSeconds,
  rankLeaderboardEntries,
} from './leaderboard-ranking';

function makeEntry(overrides: Partial<LeaderboardEntry> & { sessionId: string }): LeaderboardEntry {
  return {
    resultId: `res-${overrides.sessionId}`,
    eventId: 'evt-1',
    playerName: overrides.sessionId,
    mode: 'solo',
    difficulty: 'normal',
    outcome: 'solved',
    solvedModules: 4,
    totalModules: 4,
    elapsedMs: 90_000,
    strikes: 0,
    penaltyMs: 0,
    scoreMs: 90_000,
    source: 'online',
    completedAtMs: 1_000,
    rank: 0,
    ...overrides,
  };
}

describe('leaderboard-ranking', () => {
  it('formats scores in seconds with three decimal places', () => {
    expect(formatScoreSeconds(92_400)).toBe('92.400 s');
    expect(formatScoreSeconds(0)).toBe('0.000 s');
    expect(formatScoreSeconds(-250)).toBe('0.000 s');
  });

  it('ranks defused rounds before exploded rounds and assigns shared tie ranks', () => {
    const entries: LeaderboardEntry[] = [
      makeEntry({ sessionId: 's4', playerName: 'ExplodedFast', outcome: 'failed', solvedModules: 1, strikes: 3, scoreMs: 60_000 }),
      makeEntry({ sessionId: 's1', playerName: 'Grace', outcome: 'solved', scoreMs: 92_400, completedAtMs: 2_000 }),
      makeEntry({ sessionId: 's2', playerName: 'Linus', outcome: 'solved', scoreMs: 92_400, completedAtMs: 1_000 }),
      makeEntry({ sessionId: 's3', playerName: 'Margaret', outcome: 'solved', scoreMs: 110_000 }),
    ];

    const ranked = rankLeaderboardEntries(entries);
    expect(ranked.map((row) => row.playerName)).toEqual(['Linus', 'Grace', 'Margaret', 'ExplodedFast']);
    expect(ranked.map((row) => row.rank)).toEqual([1, 1, 3, 4]);
    expect(areLeaderboardEntriesTied(ranked[0]!, ranked[1]!)).toBe(true);
    expect(areLeaderboardEntriesTied(ranked[0]!, ranked[2]!)).toBe(false);
  });

  it('orders exploded rounds by most solved modules then fewest strikes with tie ranks', () => {
    const entries: LeaderboardEntry[] = [
      makeEntry({ sessionId: 'e1', playerName: 'TwoStrikes', outcome: 'failed', solvedModules: 3, strikes: 2 }),
      makeEntry({ sessionId: 'e2', playerName: 'OneSolved', outcome: 'failed', solvedModules: 1, strikes: 0 }),
      makeEntry({ sessionId: 'e3', playerName: 'ThreeSolvedZero', outcome: 'failed', solvedModules: 3, strikes: 1, completedAtMs: 2_000 }),
      makeEntry({ sessionId: 'e4', playerName: 'ThreeSolvedTie', outcome: 'failed', solvedModules: 3, strikes: 1, completedAtMs: 1_000 }),
    ];

    const ranked = rankLeaderboardEntries(entries);
    expect(ranked.map((row) => row.playerName)).toEqual([
      'ThreeSolvedTie',
      'ThreeSolvedZero',
      'TwoStrikes',
      'OneSolved',
    ]);
    expect(ranked.map((row) => row.rank)).toEqual([1, 1, 3, 4]);
  });
});
