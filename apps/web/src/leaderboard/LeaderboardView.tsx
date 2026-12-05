import { useEffect, useState } from 'react';
import {
  defaultBoothAdapter,
  formatDurationMs,
  type BoothAdapter,
  type DifficultyLevel,
  type LeaderboardEntry,
} from '../admin';
import './leaderboard.css';

const DIFFICULTIES: readonly DifficultyLevel[] = ['easy', 'normal', 'hard'];

export interface LeaderboardViewProps {
  readonly adapter?: BoothAdapter;
  readonly initialDifficulty?: DifficultyLevel;
}

export function LeaderboardView({
  adapter = defaultBoothAdapter,
  initialDifficulty = 'normal',
}: LeaderboardViewProps) {
  const [difficulty, setDifficulty] = useState<DifficultyLevel>(initialDifficulty);
  const [entries, setEntries] = useState<readonly LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setErrorMessage(null);

    adapter
      .getLeaderboard({ difficulty })
      .then((rows) => {
        if (active) {
          setEntries(rows);
          setLoading(false);
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setErrorMessage(error instanceof Error ? error.message : 'Failed to load leaderboard');
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [adapter, difficulty]);

  return (
    <div className="leaderboard-shell">
      <header className="leaderboard-header">
        <div>
          <h1>Solo Leaderboard</h1>
          <span className="leaderboard-muted">Lower score wins (elapsed time + strike penalties)</span>
        </div>
        {adapter.isMock ? <span className="leaderboard-mock-badge">DEV MOCK DATA</span> : null}
      </header>

      <div className="leaderboard-filters" role="group" aria-label="Difficulty filter">
        {DIFFICULTIES.map((level) => (
          <button
            key={level}
            type="button"
            className={`leaderboard-filter ${difficulty === level ? 'leaderboard-filter-active' : ''}`}
            onClick={() => setDifficulty(level)}
          >
            {level}
          </button>
        ))}
      </div>

      <section className="leaderboard-card">
        {errorMessage ? (
          <div className="leaderboard-error" role="alert">
            {errorMessage}
          </div>
        ) : loading ? (
          <p className="leaderboard-muted">Loading rankings...</p>
        ) : entries.length === 0 ? (
          <p className="leaderboard-muted">No completed {difficulty} rounds yet.</p>
        ) : (
          <table className="leaderboard-table">
            <thead>
              <tr>
                <th>Rank</th>
                <th>Player</th>
                <th>Score</th>
                <th>Time</th>
                <th>Strikes</th>
                <th>Source</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((entry) => (
                <tr key={entry.resultId}>
                  <td className="leaderboard-rank">#{entry.rank}</td>
                  <td>{entry.playerName}</td>
                  <td className="leaderboard-score">{formatDurationMs(entry.scoreMs)}</td>
                  <td>{formatDurationMs(entry.elapsedMs)}</td>
                  <td>{entry.strikes}</td>
                  <td>
                    <span className="leaderboard-source">{entry.source}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
