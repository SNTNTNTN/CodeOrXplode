import { useCallback, useEffect, useRef, useState } from 'react';
import {
  DEFAULT_STRIKE_PENALTY_MS,
  defaultBoothAdapter,
  formatDurationMs,
  type BoothAdapter,
  type DifficultyLevel,
  type LeaderboardEntry,
} from '../admin';
import jetbrainsMonoWhite from '../spectator/assets/jetbrains-mono-white.svg';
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
  initialDifficulty,
  initialEntries,
}: LeaderboardViewProps) {
  const [difficulty, setDifficulty] = useState<DifficultyLevel>(initialDifficulty ?? 'easy');
  const [strikePenaltyMs, setStrikePenaltyMs] = useState<number>(DEFAULT_STRIKE_PENALTY_MS);
  const [entries, setEntries] = useState<readonly LeaderboardEntry[]>(initialEntries ?? []);
  const [loading, setLoading] = useState(initialEntries === undefined);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const manualDifficultyRef = useRef<boolean>(initialDifficulty !== undefined);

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
    adapter
      .getSettings()
      .then((settings) => {
        if (!active) {
          return;
        }
        setStrikePenaltyMs(settings.strikePenaltyMs);
        if (!manualDifficultyRef.current) {
          setDifficulty(settings.difficulty);
        }
      })
      .catch(() => undefined);

    return () => {
      active = false;
    };
  }, [adapter]);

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

      <header className="leaderboard-topbar">
        <div className="leaderboard-brand">
          <img src={jetbrainsMonoWhite} alt="JetBrains" className="leaderboard-logo" />
          <span className="leaderboard-divider" aria-hidden="true" />
          <h1>Solo Leaderboard</h1>
        </div>

        <div className="leaderboard-header-actions">
          {!import.meta.env.PROD && adapter.isMock ? (
            <span className="leaderboard-mock-badge">DEV MOCK DATA</span>
          ) : (
            <span className="leaderboard-live-badge">LIVE</span>
          )}
          <div className="leaderboard-filters" role="group" aria-label="Difficulty filter">
            {DIFFICULTIES.map((level) => (
              <button
                key={level}
                type="button"
                className={`leaderboard-filter ${difficulty === level ? 'leaderboard-filter-active' : ''}`}
                onClick={() => {
                  manualDifficultyRef.current = true;
                  setDifficulty(level);
                }}
              >
                {level}
              </button>
            ))}
          </div>
        </div>
      </header>

      <main className="leaderboard-container">
        <div className="leaderboard-rule-note">
          Defused rounds rank first · lower score wins (elapsed time + {formatScoreSeconds(strikePenaltyMs)} per strike)
        </div>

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
            <section className="leaderboard-podium" aria-label="Top standings summary">
              {podiumEntries.map((entry) => {
                const podiumTier = Math.min(entry.rank, 3);
                return (
                  <article
                    key={entry.resultId}
                    className={`leaderboard-podium-card leaderboard-podium-rank-${podiumTier}`}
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

                    <div className="leaderboard-podium-main">
                      <h2 className="leaderboard-podium-player">{entry.playerName}</h2>
                      <div className="leaderboard-podium-score">{formatScoreSeconds(entry.scoreMs)}</div>
                    </div>

                    <div className="leaderboard-podium-meta">
                      <span>{formatDurationMs(entry.elapsedMs)} elapsed</span>
                      <span>
                        {entry.solvedModules}/{entry.totalModules} modules
                      </span>
                      <span>{entry.strikes} strikes</span>
                    </div>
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
      </main>
    </div>
  );
}
