import { useCallback, useEffect, useState } from 'react';
import {
  defaultBoothAdapter,
  type BoothAdapter,
  type DifficultyLevel,
  type LeaderboardEntry,
  type SpectatorSnapshot,
} from '../admin';
import { formatScoreSeconds } from '../leaderboard/leaderboard-ranking';
import { AnimatedBombVisual } from './AnimatedBombVisual';
import { JoinQrCode } from './JoinQrCode';
import jetbrainsMonoWhite from './assets/jetbrains-mono-white.svg';
import {
  DEFAULT_STALE_THRESHOLD_MS,
  computeRemainingMs,
  computeServerOffsetMs,
  formatSpectatorTimer,
  isSnapshotStale,
} from './spectator-clock';
import './spectator.css';

const DIFFICULTIES: readonly DifficultyLevel[] = ['easy', 'normal', 'hard'];
const CRITICAL_REMAINING_MS = 30_000;

export interface SpectatorViewProps {
  readonly adapter?: BoothAdapter;
  readonly initialSnapshot?: SpectatorSnapshot;
  readonly initialEntries?: readonly LeaderboardEntry[];
  readonly initialDifficulty?: DifficultyLevel;
}

export function SpectatorView({
  adapter = defaultBoothAdapter,
  initialSnapshot,
  initialEntries,
  initialDifficulty = 'normal',
}: SpectatorViewProps) {
  const [snapshot, setSnapshot] = useState<SpectatorSnapshot | null>(initialSnapshot ?? null);
  const [difficulty, setDifficulty] = useState<DifficultyLevel>(initialDifficulty);
  const [entries, setEntries] = useState<readonly LeaderboardEntry[]>(initialEntries ?? []);
  const [loadingBoard, setLoadingBoard] = useState(initialEntries === undefined);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [lastReceivedAtMs, setLastReceivedAtMs] = useState<number | null>(
    initialSnapshot ? initialSnapshot.serverTimeMs : null,
  );
  const [serverOffsetMs, setServerOffsetMs] = useState<number>(0);
  const [nowMs, setNowMs] = useState<number>(() => initialSnapshot?.serverTimeMs ?? Date.now());

  const loadLeaderboard = useCallback(
    async (targetDifficulty: DifficultyLevel, showSpinner: boolean) => {
      if (showSpinner) {
        setLoadingBoard(true);
      }
      try {
        const rows = await adapter.getLeaderboard({ difficulty: targetDifficulty, limit: 10 });
        setEntries(rows);
      } catch (error: unknown) {
        setErrorMessage(error instanceof Error ? error.message : 'Unable to reach booth server');
      } finally {
        setLoadingBoard(false);
      }
    },
    [adapter],
  );

  useEffect(() => {
    let active = true;

    const applySnapshot = (next: SpectatorSnapshot) => {
      const clientNow = Date.now();
      setSnapshot(next);
      setLastReceivedAtMs(clientNow);
      setServerOffsetMs(computeServerOffsetMs(next.serverTimeMs, clientNow));
      setNowMs(clientNow);
      setErrorMessage(null);
    };

    adapter
      .getSpectatorSnapshot()
      .then((next) => {
        if (active) {
          applySnapshot(next);
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setErrorMessage(error instanceof Error ? error.message : 'Unable to reach booth server');
        }
      });

    void loadLeaderboard(difficulty, initialEntries === undefined);

    const unsubscribe = adapter.subscribeSpectator((next) => {
      if (active) {
        applySnapshot(next);
        void loadLeaderboard(difficulty, false);
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [adapter, difficulty, initialEntries, loadLeaderboard]);

  const featuredSession = snapshot?.featuredSession ?? null;
  const isPlaying = featuredSession?.status === 'playing';

  useEffect(() => {
    if (adapter.isMock && !isPlaying) {
      return undefined;
    }
    const intervalHandle = window.setInterval(() => {
      setNowMs(Date.now());
    }, isPlaying ? 250 : 1000);

    return () => {
      window.clearInterval(intervalHandle);
    };
  }, [adapter.isMock, isPlaying]);

  const isStale =
    snapshot !== null &&
    (snapshot.connectionState !== 'live' ||
      (!adapter.isMock &&
        lastReceivedAtMs !== null &&
        isSnapshotStale(lastReceivedAtMs, nowMs, DEFAULT_STALE_THRESHOLD_MS)));

  const statusLabel = errorMessage
    ? 'Offline'
    : isStale
      ? snapshot?.connectionState === 'offline'
        ? 'Offline'
        : 'Stale'
      : 'Live';

  const activePlayerCount = snapshot?.activeSessions.length ?? 0;
  const joinPath = snapshot?.joinPath ?? '/play';
  const remainingMs =
    isPlaying && featuredSession
      ? computeRemainingMs(featuredSession.deadlineAtMs, nowMs, serverOffsetMs)
      : null;
  const formattedTimer = remainingMs !== null ? formatSpectatorTimer(remainingMs) : '03:00';
  const isCritical =
    isPlaying &&
    featuredSession !== null &&
    ((remainingMs !== null && remainingMs <= CRITICAL_REMAINING_MS) ||
      featuredSession.strikes >= Math.max(1, featuredSession.maxStrikes - 1));
  const bombMode = isPlaying ? (isCritical ? 'critical' : 'playing') : 'idle';
  const latestFeaturedEvent =
    isPlaying && featuredSession
      ? snapshot?.recentModuleEvents.find((event) => event.sessionId === featuredSession.sessionId) ?? null
      : null;

  return (
    <div className="spectator-shell">
      <div className="jb-spectrum-bar" />

      <header className="spectator-topbar">
        <div className="spectator-brand">
          <img src={jetbrainsMonoWhite} alt="JetBrains" className="spectator-logo" />
          <span className="spectator-divider" aria-hidden="true" />
          <span className="spectator-title">{snapshot?.eventName ?? 'Code or Explode'}</span>
        </div>

        <div className="spectator-status-bar">
          {activePlayerCount > 0 ? (
            <span className="spectator-active-count">
              {activePlayerCount} playing now
            </span>
          ) : null}
          <span className={`spectator-status-dot ${errorMessage || isStale ? 'is-offline' : 'is-live'}`}>
            {statusLabel}
          </span>
          {adapter.isMock ? <span className="spectator-mock-tag">Mock</span> : null}
        </div>
      </header>

      {errorMessage ? (
        <div className="spectator-stale-banner" role="alert">
          Disconnected — {errorMessage}
        </div>
      ) : isStale && snapshot ? (
        <div className="spectator-stale-banner" role="status">
          Display is {statusLabel.toUpperCase()} — showing last known standings
        </div>
      ) : null}

      <main className="spectator-workspace">
        <section className="spectator-hero">
          <div className="spectator-hero-head">
            <h1 className="spectator-cta-heading">Defuse the code in 3 minutes.</h1>
            <p className="spectator-cta-meta">
              Solo challenge · 3 strikes max · +15s penalty per strike
            </p>
            {isPlaying && featuredSession ? (
              <div className={`spectator-live-strip ${isCritical ? 'spectator-live-critical' : ''}`}>
                <span className="spectator-live-pill">LIVE</span>
                <strong className="spectator-live-player">{featuredSession.playerName}</strong>
                <span className="spectator-live-timer">{formattedTimer}</span>
                <span className="spectator-live-metric">
                  {featuredSession.solvedModules}/{featuredSession.totalModules} modules
                </span>
                <span className="spectator-live-metric">
                  {featuredSession.strikes}/{featuredSession.maxStrikes} strikes
                </span>
                {latestFeaturedEvent ? (
                  <span className="spectator-live-event">{latestFeaturedEvent.summary}</span>
                ) : null}
              </div>
            ) : null}
          </div>

          <div className="spectator-hero-center">
            <AnimatedBombVisual
              mode={bombMode}
              activeCount={activePlayerCount}
              timerText={formattedTimer}
              strikes={isPlaying && featuredSession ? featuredSession.strikes : 1}
              maxStrikes={isPlaying && featuredSession ? featuredSession.maxStrikes : 3}
              solvedModules={isPlaying && featuredSession ? featuredSession.solvedModules : 2}
              totalModules={isPlaying && featuredSession ? featuredSession.totalModules : 4}
            />
          </div>

          <div className="spectator-hero-footer">
            <JoinQrCode joinPath={joinPath} compact />
            {snapshot?.topRecord ? (
              <div className="spectator-record-callout">
                <span className="spectator-record-label">Time to beat</span>
                <strong className="spectator-record-value">
                  {formatScoreSeconds(snapshot.topRecord.scoreMs)}
                </strong>
                <span className="spectator-record-holder">{snapshot.topRecord.playerName}</span>
              </div>
            ) : null}
          </div>
        </section>

        <aside className="spectator-rail" aria-label="Live leaderboard">
          <div className="spectator-rail-header">
            <h2 className="spectator-rail-title">Leaderboard</h2>
            <div className="spectator-filters" role="group" aria-label="Difficulty filter">
              {DIFFICULTIES.map((level) => (
                <button
                  key={level}
                  type="button"
                  className={`spectator-filter ${difficulty === level ? 'spectator-filter-active' : ''}`}
                  onClick={() => setDifficulty(level)}
                >
                  {level}
                </button>
              ))}
            </div>
          </div>

          {loadingBoard ? (
            <p className="spectator-muted">Loading standings...</p>
          ) : entries.length === 0 ? (
            <p className="spectator-muted">
              No completed {difficulty} rounds yet. Scan to set the first score.
            </p>
          ) : (
            <ol className="spectator-rank-list">
              {entries.map((entry) => (
                <li
                  key={entry.resultId}
                  className={`spectator-rank-row ${
                    entry.rank === 1 ? 'spectator-rank-first' : ''
                  } ${entry.outcome === 'failed' ? 'spectator-rank-failed' : ''}`}
                >
                  <span className="spectator-rank-num">#{entry.rank}</span>

                  <div className="spectator-rank-player">
                    <span className="spectator-player-name">{entry.playerName}</span>
                    <span className="spectator-player-sub">
                      {entry.outcome === 'solved' ? 'Defused' : 'Exploded'} · {entry.solvedModules}/
                      {entry.totalModules} · {entry.strikes} {entry.strikes === 1 ? 'strike' : 'strikes'}
                    </span>
                  </div>

                  <span className="spectator-rank-score">{formatScoreSeconds(entry.scoreMs)}</span>
                </li>
              ))}
            </ol>
          )}
        </aside>
      </main>
    </div>
  );
}
