import { useEffect, useState } from 'react';
import {
  defaultBoothAdapter,
  formatCountdownMs,
  formatDurationMs,
  type BoothAdapter,
  type SpectatorSnapshot,
} from '../admin';
import './spectator.css';

export interface SpectatorViewProps {
  readonly adapter?: BoothAdapter;
}

export function SpectatorView({ adapter = defaultBoothAdapter }: SpectatorViewProps) {
  const [snapshot, setSnapshot] = useState<SpectatorSnapshot | null>(null);
  const [selectedSessionId, setSelectedSessionId] = useState<string | undefined>(undefined);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    adapter
      .getSpectatorSnapshot(selectedSessionId)
      .then((next) => {
        if (active) {
          setSnapshot(next);
          setErrorMessage(null);
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setErrorMessage(error instanceof Error ? error.message : 'Unable to reach booth server');
        }
      });

    const unsubscribe = adapter.subscribeSpectator((next) => {
      if (active) {
        setSnapshot(next);
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [adapter, selectedSessionId]);

  const activeSession = snapshot?.featuredSession ?? null;

  return (
    <div className="spectator-shell">
      <header className="spectator-topbar">
        <h1 className="spectator-title">{snapshot?.eventName ?? 'Code or Explode'}</h1>
        <div className="spectator-badges">
          {adapter.isMock ? <span className="spectator-mock-badge">DEV MOCK DATA</span> : null}
          {snapshot?.topRecord ? (
            <span className="spectator-muted">
              Record: {snapshot.topRecord.playerName} ({formatDurationMs(snapshot.topRecord.scoreMs)})
            </span>
          ) : null}
        </div>
      </header>

      {errorMessage ? (
        <div className="spectator-stale-banner" role="alert">
          Disconnected — {errorMessage}
        </div>
      ) : snapshot && snapshot.connectionState !== 'live' ? (
        <div className="spectator-stale-banner" role="status">
          Display is {snapshot.connectionState.toUpperCase()} — showing last known state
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
        <p className="spectator-muted">Connecting to booth display...</p>
      ) : activeSession ? (
        <main className="spectator-grid">
          <section className="spectator-panel">
            <div>
              <div className="spectator-muted">
                ACTIVE SOLO ROUND · {activeSession.difficulty.toUpperCase()}
              </div>
              <h2>{activeSession.playerName}</h2>
            </div>
            <div className="spectator-timer">
              {formatCountdownMs(activeSession.deadlineAtMs, snapshot.serverTimeMs)}
            </div>
            <div className="spectator-metrics">
              <span>
                Modules: {activeSession.solvedModules} / {activeSession.totalModules}
              </span>
              <span className="spectator-strikes">
                Strikes: {activeSession.strikes} / {activeSession.maxStrikes}
              </span>
            </div>
          </section>

          <section className="spectator-panel">
            <h2>Live Activity</h2>
            {snapshot.recentModuleEvents.length === 0 ? (
              <p className="spectator-muted">Waiting for next validated module action...</p>
            ) : (
              <ul className="spectator-events">
                {snapshot.recentModuleEvents.map((event) => (
                  <li
                    key={event.eventId}
                    className={`spectator-event-item spectator-event-${event.outcome}`}
                  >
                    <strong>[{event.moduleType}]</strong> {event.summary}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </main>
      ) : (
        <main className="spectator-grid">
          <section className="spectator-panel">
            <div>
              <h2>Defuse the Device in 3 Minutes</h2>
              <p className="spectator-muted">Scan the QR on your phone to start a Solo round.</p>
            </div>
            <div className="spectator-qr-box">JOIN QR · {snapshot.joinPath}</div>
          </section>

          <section className="spectator-panel">
            <h2>Booth Record</h2>
            {snapshot.topRecord ? (
              <div>
                <div className="spectator-timer">{formatDurationMs(snapshot.topRecord.scoreMs)}</div>
                <p className="spectator-muted">
                  {snapshot.topRecord.playerName} · {snapshot.topRecord.difficulty} ·{' '}
                  {snapshot.topRecord.strikes} strikes
                </p>
              </div>
            ) : (
              <p className="spectator-muted">No record set yet — be the first to defuse!</p>
            )}
          </section>
        </main>
      )}
    </div>
  );
}
