import { useCallback, useEffect, useState } from 'react';
import {
  defaultBoothAdapter,
  formatDurationMs,
  type BoothAdapter,
  type DifficultyLevel,
  type LeaderboardEntry,
} from '../admin';
import jetbrainsLogo from '../spectator/assets/jetbrains.svg';
import { formatScoreSeconds } from './leaderboard-ranking';
import './leaderboard.css';

const DIFFICULTIES: readonly DifficultyLevel[] = ['easy', 'normal', 'hard'];

export interface LeaderboardViewProps {
  readonly adapter?: BoothAdapter;
  readonly initialDifficulty?: DifficultyLevel;
  readonly initialEntries?: readonly LeaderboardEntry[];
}

export function LeaderboardView({
  adapter = defaultBoothAdapter,
  initialDifficulty = 'normal',
  initialEntries,
}: LeaderboardViewProps) {
  const [difficulty, setDifficulty] = useState<DifficultyLevel>(initialDifficulty);
  const [entries, setEntries] = useState<readonly LeaderboardEntry[]>(initialEntries ?? []);
  const [loading, setLoading] = useState(initialEntries === undefined);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadLeaderboard = useCallback(
    async (targetDifficulty: DifficultyLevel, showSpinner: boolean) => {
      if (showSpinner) {
        setLoading(true);
      }
      setErrorMessage(null);

      try {
        const rows = await adapter.getLeaderboard({ difficulty: targetDifficulty });
        setEntries(rows);
      } catch (error: unknown) {
        setErrorMessage(error instanceof Error ? error.message : 'Failed to load leaderboard');
      } finally {
        setLoading(false);
      }
    },
    [adapter],
  );

  useEffect(() => {
    let active = true;
    if (initialEntries === undefined) {
      setLoading(true);
    }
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

    const unsubscribe = adapter.subscribeSpectator(() => {
      if (active) {
        void loadLeaderboard(difficulty, false);
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [adapter, difficulty, initialEntries, loadLeaderboard]);

  const podiumEntries = entries.slice(0, 3);

  return (
    <div className="leaderboard-shell">
      <div className="jb-spectrum-bar" />

      <div className="leaderboard-container">
        <header className="leaderboard-header">
          <div className="leaderboard-brand">
            <div className="jb-logo-badge">
              <img src={jetbrainsLogo} alt="JetBrains" className="jb-brand-logo" />
            </div>
            <div>
              <span className="leaderboard-eyebrow">CODE OR EXPLODE · OFFICIAL STANDINGS</span>
              <h1>Solo Leaderboard</h1>
              <span className="leaderboard-muted">
                Defused rounds rank first · lower score wins (elapsed + 15.000 s per strike)
              </span>
            </div>
          </div>

          <div className="leaderboard-header-actions">
            {adapter.isMock ? <span className="leaderboard-mock-badge">DEV MOCK DATA</span> : null}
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
          </div>
        </header>

        {errorMessage ? (
          <section className="leaderboard-card">
            <div className="leaderboard-error" role="alert">
              {errorMessage}
            </div>
          </section>
        ) : loading ? (
          <section className="leaderboard-card">
            <p className="leaderboard-muted">Loading rankings...</p>
          </section>
        ) : entries.length === 0 ? (
          <section className="leaderboard-card">
            <p className="leaderboard-muted">No completed {difficulty} rounds yet.</p>
          </section>
        ) : (
          <>
            <section className="leaderboard-podium" aria-label="Top podium standings">
              {podiumEntries.map((entry, index) => {
                const podiumTier = Math.min(entry.rank, 3);
                return (
                  <article
                    key={entry.resultId}
                    className={`leaderboard-podium-card leaderboard-podium-rank-${podiumTier}`}
                    style={{ animationDelay: `${index * 70}ms` }}
                  >
                    <div className="leaderboard-podium-top">
                      <span className="leaderboard-podium-rank">#{entry.rank}</span>
                      <span
                        className={`leaderboard-outcome ${
                          entry.outcome === 'solved'
                            ? 'leaderboard-outcome-solved'
                            : 'leaderboard-outcome-failed'
                        }`}
                      >
                        {entry.outcome === 'solved' ? 'DEFUSED' : 'EXPLODED'}
                      </span>
                    </div>

                    <h2 className="leaderboard-podium-player">{entry.playerName}</h2>
                    <div className="leaderboard-podium-score">{formatScoreSeconds(entry.scoreMs)}</div>

                    <dl className="leaderboard-podium-meta">
                      <div>
                        <dt>Elapsed</dt>
                        <dd>{formatDurationMs(entry.elapsedMs)}</dd>
                      </div>
                      <div>
                        <dt>Modules</dt>
                        <dd>
                          {entry.solvedModules}/{entry.totalModules}
                        </dd>
                      </div>
                      <div>
                        <dt>Strikes</dt>
                        <dd>{entry.strikes}</dd>
                      </div>
                    </dl>
                  </article>
                );
              })}
            </section>

            <section className="leaderboard-card">
              <div className="leaderboard-table-wrap">
                <table className="leaderboard-table">
                  <thead>
                    <tr>
                      <th>Rank</th>
                      <th>Player</th>
                      <th>Status</th>
                      <th>Score</th>
                      <th>Elapsed</th>
                      <th>Modules</th>
                      <th>Strikes</th>
                      <th>Source</th>
                    </tr>
                  </thead>
                  <tbody>
                    {entries.map((entry) => (
                      <tr
                        key={entry.resultId}
                        className={entry.outcome === 'failed' ? 'leaderboard-row-failed' : ''}
                      >
                        <td className="leaderboard-rank">#{entry.rank}</td>
                        <td className="leaderboard-player">{entry.playerName}</td>
                        <td>
                          <span
                            className={`leaderboard-outcome ${
                              entry.outcome === 'solved'
                                ? 'leaderboard-outcome-solved'
                                : 'leaderboard-outcome-failed'
                            }`}
                          >
                            {entry.outcome === 'solved' ? 'DEFUSED' : 'EXPLODED'}
                          </span>
                        </td>
                        <td className="leaderboard-score">{formatScoreSeconds(entry.scoreMs)}</td>
                        <td className="leaderboard-mono">{formatDurationMs(entry.elapsedMs)}</td>
                        <td className="leaderboard-mono">
                          {entry.solvedModules}/{entry.totalModules}
                        </td>
                        <td className="leaderboard-mono">{entry.strikes}</td>
                        <td>
                          <span className="leaderboard-source">{entry.source}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}
      </div>
    </div>
  );
}
