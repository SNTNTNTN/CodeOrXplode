import { useEffect, useState } from 'react';
import {
  defaultBoothAdapter,
  type BoothAdapter,
  type LeaderboardEntry,
  type SpectatorSnapshot,
} from '../admin';
import { formatScoreSeconds } from '../leaderboard/leaderboard-ranking';
import { AnimatedBombVisual } from './AnimatedBombVisual';
import { JoinQrCode } from './JoinQrCode';
import { PublicModuleActivity } from './PublicModuleActivity';
import jetbrainsLogo from './assets/jetbrains.svg';
import {
  DEFAULT_STALE_THRESHOLD_MS,
  computeRemainingMs,
  computeServerOffsetMs,
  formatSpectatorTimer,
  isSnapshotStale,
} from './spectator-clock';
import './spectator.css';

const CRITICAL_THRESHOLD_MS = 30_000;

export interface SpectatorViewProps {
  readonly adapter?: BoothAdapter;
  readonly initialSnapshot?: SpectatorSnapshot;
  readonly initialTopThree?: readonly LeaderboardEntry[];
}

export function SpectatorView({
  adapter = defaultBoothAdapter,
  initialSnapshot,
  initialTopThree,
}: SpectatorViewProps) {
  const [snapshot, setSnapshot] = useState<SpectatorSnapshot | null>(initialSnapshot ?? null);
  const [topThree, setTopThree] = useState<readonly LeaderboardEntry[]>(initialTopThree ?? []);
  const [selectedSessionId, setSelectedSessionId] = useState<string | undefined>(undefined);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [serverOffsetMs, setServerOffsetMs] = useState(0);
  const [lastReceivedAtMs, setLastReceivedAtMs] = useState<number | null>(
    initialSnapshot ? initialSnapshot.serverTimeMs : null,
  );
  const [nowMs, setNowMs] = useState<number>(() => initialSnapshot?.serverTimeMs ?? Date.now());

  useEffect(() => {
    let active = true;

    const applySnapshot = (next: SpectatorSnapshot) => {
      const clientNow = Date.now();
      setSnapshot(next);
      setServerOffsetMs(computeServerOffsetMs(next.serverTimeMs, clientNow));
      setLastReceivedAtMs(clientNow);
      setNowMs(clientNow);
      setErrorMessage(null);
    };

    const loadTopThree = () => {
      adapter
        .getLeaderboard({ difficulty: 'normal', limit: 3 })
        .then((rows) => {
          if (active) {
            setTopThree(rows);
          }
        })
        .catch(() => undefined);
    };

    adapter
      .getSpectatorSnapshot(selectedSessionId)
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

    loadTopThree();

    const unsubscribe = adapter.subscribeSpectator((next) => {
      if (active) {
        applySnapshot(next);
        loadTopThree();
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [adapter, selectedSessionId]);

  useEffect(() => {
    const intervalHandle = window.setInterval(() => {
      setNowMs(Date.now());
    }, 100);

    return () => {
      window.clearInterval(intervalHandle);
    };
  }, []);

  const activeSession =
    snapshot?.activeSessions.find((session) => session.sessionId === selectedSessionId) ??
    snapshot?.featuredSession ??
    null;

  const isStale =
    snapshot !== null &&
    (snapshot.connectionState !== 'live' ||
      (lastReceivedAtMs !== null && isSnapshotStale(lastReceivedAtMs, nowMs, DEFAULT_STALE_THRESHOLD_MS)));

  const remainingMs = activeSession
    ? computeRemainingMs(activeSession.deadlineAtMs, nowMs, serverOffsetMs)
    : 0;
  const isCritical = activeSession?.status === 'playing' && remainingMs <= CRITICAL_THRESHOLD_MS;

  const bombMode: 'idle' | 'playing' | 'critical' | 'solved' | 'failed' = !activeSession
    ? 'idle'
    : activeSession.status === 'solved'
      ? 'solved'
      : activeSession.status === 'failed'
        ? 'failed'
        : isCritical
          ? 'critical'
          : 'playing';

  const timerClass =
    activeSession?.status === 'solved'
      ? 'spectator-timer spectator-timer-solved'
      : activeSession?.status === 'failed'
        ? 'spectator-timer spectator-timer-failed'
        : isCritical
          ? 'spectator-timer spectator-timer-critical'
          : 'spectator-timer';

  return (
    <div className="spectator-shell">
      <div className="jb-spectrum-bar" />

      <div className="spectator-stage">
        <header className="spectator-topbar">
          <div className="spectator-brand">
            <div className="jb-logo-badge">
              <img src={jetbrainsLogo} alt="JetBrains" className="jb-brand-logo" />
            </div>
            <div>
              <span className="spectator-eyebrow">CODE OR EXPLODE · BOOTH ARENA</span>
              <h1 className="spectator-title">{snapshot?.eventName ?? 'Code or Explode'}</h1>
            </div>
          </div>

          <div className="spectator-badges">
            <span
              className={`spectator-conn-badge ${
                errorMessage || isStale ? 'spectator-conn-stale' : 'spectator-conn-live'
              }`}
            >
              {errorMessage ? 'OFFLINE' : isStale ? snapshot?.connectionState.toUpperCase() ?? 'STALE' : 'LIVE'}
            </span>
            {adapter.isMock ? <span className="spectator-mock-badge">DEV MOCK DATA</span> : null}
            {snapshot?.topRecord ? (
              <span className="spectator-record-pill">
                RECORD · {snapshot.topRecord.playerName} · {formatScoreSeconds(snapshot.topRecord.scoreMs)}
              </span>
            ) : null}
          </div>
        </header>

        {errorMessage ? (
          <div className="spectator-stale-banner" role="alert">
            Disconnected — {errorMessage}
          </div>
        ) : isStale && snapshot ? (
          <div className="spectator-stale-banner" role="status">
            Display is {snapshot.connectionState !== 'live' ? snapshot.connectionState.toUpperCase() : 'STALE'} — showing last known state
          </div>
        ) : null}

        {snapshot && snapshot.activeSessions.length > 1 ? (
          <div className="spectator-selector" role="group" aria-label="Active sessions">
            <span className="spectator-muted">Featured session:</span>
            {snapshot.activeSessions.map((session) => (
              <button
                key={session.sessionId}
                type="button"
                className={`spectator-session-btn ${
                  session.sessionId === activeSession?.sessionId ? 'spectator-session-btn-active' : ''
                }`}
                onClick={() => setSelectedSessionId(session.sessionId)}
              >
                {session.playerName} ({session.difficulty})
              </button>
            ))}
          </div>
        ) : null}

        {!snapshot ? (
          <section className="spectator-panel spectator-connecting">
            <AnimatedBombVisual mode="idle" />
            <p className="spectator-muted">Connecting to booth display...</p>
          </section>
        ) : activeSession ? (
          <main className="spectator-grid">
            <section className="spectator-panel spectator-hero-panel">
              <div className="spectator-round-header">
                <div>
                  <span className="spectator-mode-tag">
                    ACTIVE SOLO ROUND · {activeSession.difficulty.toUpperCase()}
                  </span>
                  <h2 className="spectator-player-name">{activeSession.playerName}</h2>
                </div>
                <span className={`spectator-status-pill spectator-status-${activeSession.status}`}>
                  {activeSession.status.toUpperCase()}
                </span>
              </div>

              <div className="spectator-core-stage">
                <div className="spectator-timer-block">
                  <span className="spectator-hud-label">TIME REMAINING</span>
                  <div className={timerClass}>{formatSpectatorTimer(remainingMs)}</div>
                </div>
                <AnimatedBombVisual
                  mode={bombMode}
                  strikes={activeSession.strikes}
                  maxStrikes={activeSession.maxStrikes}
                />
              </div>

              <div className="spectator-hud-metrics">
                <div className="spectator-metric-card">
                  <div className="spectator-metric-head">
                    <span className="spectator-hud-label">MODULE PROGRESS</span>
                    <strong className="spectator-metric-value">
                      {activeSession.solvedModules} / {activeSession.totalModules}
                    </strong>
                  </div>
                  <div className="spectator-leds" aria-label="Module progress indicators">
                    {Array.from({ length: activeSession.totalModules }, (_, index) => (
                      <span
                        key={index}
                        className={`spectator-led ${
                          index < activeSession.solvedModules ? 'spectator-led-solved' : ''
                        }`}
                      />
                    ))}
                  </div>
                </div>

                <div className="spectator-metric-card">
                  <div className="spectator-metric-head">
                    <span className="spectator-hud-label">STRIKES (+15s PENALTY)</span>
                    <strong className="spectator-metric-value spectator-strikes">
                      {activeSession.strikes} / {activeSession.maxStrikes}
                    </strong>
                  </div>
                  <div className="spectator-strike-dots" aria-label="Strike indicators">
                    {Array.from({ length: activeSession.maxStrikes }, (_, index) => (
                      <span
                        key={index}
                        className={`spectator-strike-dot ${
                          index < activeSession.strikes ? 'spectator-strike-dot-lit' : ''
                        }`}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </section>

            <PublicModuleActivity events={snapshot.recentModuleEvents} />
          </main>
        ) : (
          <main className="spectator-grid spectator-idle-grid">
            <section className="spectator-panel spectator-hero-panel">
              <div className="spectator-idle-hero">
                <div>
                  <span className="spectator-mode-tag">SOLO CODE-DEFUSAL CHALLENGE</span>
                  <h2 className="spectator-cta-heading">DEFUSE THE CODE IN 3 MINUTES</h2>
                  <p className="spectator-cta-copy">
                    Scan the QR code on your phone to join a Solo round, solve live code modules,
                    and set the fastest score at the JetBrains booth.
                  </p>
                </div>
                <AnimatedBombVisual mode="idle" />
              </div>

              <div className="spectator-standings-strip">
                <div className="spectator-record-box">
                  <span className="spectator-hud-label">BOOTH RECORD</span>
                  {snapshot.topRecord ? (
                    <>
                      <div className="spectator-record-score">
                        {formatScoreSeconds(snapshot.topRecord.scoreMs)}
                      </div>
                      <div className="spectator-muted">
                        {snapshot.topRecord.playerName} · {snapshot.topRecord.difficulty.toUpperCase()} ·{' '}
                        {snapshot.topRecord.strikes} strikes
                      </div>
                    </>
                  ) : (
                    <p className="spectator-muted">No record set yet — be the first to defuse!</p>
                  )}
                </div>

                <div className="spectator-top3-box">
                  <span className="spectator-hud-label">TOP 3 STANDINGS</span>
                  {topThree.length === 0 ? (
                    <p className="spectator-muted">Waiting for first completed runs.</p>
                  ) : (
                    <ol className="spectator-top3-list">
                      {topThree.map((entry) => (
                        <li key={entry.resultId} className="spectator-top3-item">
                          <span className="spectator-top3-rank">#{entry.rank}</span>
                          <span className="spectator-top3-name">{entry.playerName}</span>
                          <span className="spectator-top3-score">{formatScoreSeconds(entry.scoreMs)}</span>
                        </li>
                      ))}
                    </ol>
                  )}
                </div>
              </div>
            </section>

            <section className="spectator-panel spectator-qr-panel">
              <JoinQrCode joinPath={snapshot.joinPath} />
              <div className="spectator-rules-strip">
                <div>
                  <span>DURATION</span>
                  <strong>03:00</strong>
                </div>
                <div>
                  <span>STRIKE LIMIT</span>
                  <strong>3 MAX</strong>
                </div>
                <div>
                  <span>PENALTY</span>
                  <strong>+15.0s</strong>
                </div>
              </div>
            </section>
          </main>
        )}
      </div>
    </div>
  );
}
