import { useCallback, useEffect, useState } from 'react';
import type {
  BoothAdapter,
  DraftEventSettings,
  EventStats,
  ModuleCatalogEntry,
  OfflineResultImport,
  RewardClaim,
  RewardInventorySummary,
  SpectatorSessionSummary,
} from './booth-contract';
import { formatDurationMs } from './format-ms';
import { defaultBoothAdapter } from './mock-booth-adapter';
import { RewardsOverview } from './rewards';
import './admin.css';

type AdminTab = 'settings' | 'rewards' | 'offline' | 'stats';

export interface AdminViewProps {
  readonly adapter?: BoothAdapter;
}

export function AdminView({ adapter = defaultBoothAdapter }: AdminViewProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('settings');
  const [settings, setSettings] = useState<DraftEventSettings | null>(null);
  const [catalog, setCatalog] = useState<readonly ModuleCatalogEntry[]>([]);
  const [activeSessions, setActiveSessions] = useState<readonly SpectatorSessionSummary[]>([]);
  const [inventory, setInventory] = useState<RewardInventorySummary | null>(null);
  const [claims, setClaims] = useState<readonly RewardClaim[]>([]);
  const [offlineResults, setOfflineResults] = useState<readonly OfflineResultImport[]>([]);
  const [stats, setStats] = useState<EventStats | null>(null);
  const [busyClaimId, setBusyClaimId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    try {
      setErrorMessage(null);
      const [
        nextSettings,
        nextCatalog,
        snapshot,
        nextInventory,
        nextClaims,
        nextOffline,
        nextStats,
      ] = await Promise.all([
        adapter.getSettings(),
        adapter.getModuleCatalog(),
        adapter.getSpectatorSnapshot(),
        adapter.getRewardInventory(),
        adapter.getRewardClaims(),
        adapter.getOfflineResults(),
        adapter.getEventStats(),
      ]);
      setSettings(nextSettings);
      setCatalog(nextCatalog);
      setActiveSessions(snapshot.activeSessions);
      setInventory(nextInventory);
      setClaims(nextClaims);
      setOfflineResults(nextOffline);
      setStats(nextStats);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Failed to load booth data');
    }
  }, [adapter]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function handleStartRound() {
    try {
      setErrorMessage(null);
      await adapter.startRound();
      await loadAll();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Failed to start round');
    }
  }

  async function handleToggleAccepting() {
    if (!settings) {
      return;
    }
    try {
      setErrorMessage(null);
      await adapter.updateSettings({ acceptingSessions: !settings.acceptingSessions });
      await loadAll();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Failed to update session intake');
    }
  }

  async function handleResetSession(sessionId: string) {
    try {
      setErrorMessage(null);
      await adapter.resetSession(sessionId);
      await loadAll();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Failed to reset session');
    }
  }

  async function handleResetSpectator() {
    try {
      setErrorMessage(null);
      await adapter.resetSpectator();
      await loadAll();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Failed to reset spectator');
    }
  }

  async function handleResetEvent() {
    try {
      setErrorMessage(null);
      await adapter.resetEvent();
      await loadAll();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Failed to reset event');
    }
  }

  async function handleConfirmClaim(claimId: string) {
    try {
      setErrorMessage(null);
      setBusyClaimId(claimId);
      await adapter.confirmRewardClaim(claimId);
      await loadAll();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Failed to confirm claim');
    } finally {
      setBusyClaimId(null);
    }
  }

  async function handleApproveOffline(importId: string) {
    try {
      setErrorMessage(null);
      await adapter.approveOfflineResult(importId);
      await loadAll();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Failed to approve offline result');
    }
  }

  async function handleRejectOffline(importId: string) {
    try {
      setErrorMessage(null);
      await adapter.rejectOfflineResult(importId, 'Rejected during admin review');
      await loadAll();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Failed to reject offline result');
    }
  }

  return (
    <div className="booth-shell">
      <header className="booth-header">
        <div>
          <h1>Booth Admin</h1>
          {settings ? <span className="booth-muted">{settings.eventName} ({settings.eventId})</span> : null}
        </div>
        {adapter.isMock ? <span className="booth-mock-banner">DEV MOCK DATA</span> : null}
      </header>

      {errorMessage ? <div className="booth-error" role="alert">{errorMessage}</div> : null}

      <nav className="booth-tabs" aria-label="Admin sections">
        <button
          type="button"
          className={`booth-tab ${activeTab === 'settings' ? 'booth-tab-active' : ''}`}
          onClick={() => setActiveTab('settings')}
        >
          Settings &amp; Rounds
        </button>
        <button
          type="button"
          className={`booth-tab ${activeTab === 'rewards' ? 'booth-tab-active' : ''}`}
          onClick={() => setActiveTab('rewards')}
        >
          Rewards
        </button>
        <button
          type="button"
          className={`booth-tab ${activeTab === 'offline' ? 'booth-tab-active' : ''}`}
          onClick={() => setActiveTab('offline')}
        >
          Offline Results
        </button>
        <button
          type="button"
          className={`booth-tab ${activeTab === 'stats' ? 'booth-tab-active' : ''}`}
          onClick={() => setActiveTab('stats')}
        >
          Statistics
        </button>
      </nav>

      {activeTab === 'settings' ? (
        <section className="booth-section">
          <div className="booth-section-header">
            <h2>Event Settings &amp; Solo Round Controls</h2>
            <span className="booth-pill">Mode: Solo</span>
          </div>

          {!settings ? (
            <p className="booth-muted">Loading settings...</p>
          ) : (
            <>
              <dl className="booth-kv">
                <div>
                  <dt>Difficulty</dt>
                  <dd>{settings.difficulty}</dd>
                </div>
                <div>
                  <dt>Round Duration</dt>
                  <dd>{formatDurationMs(settings.durationMs)}</dd>
                </div>
                <div>
                  <dt>Modules per Round</dt>
                  <dd>{settings.moduleCount}</dd>
                </div>
                <div>
                  <dt>Max Strikes</dt>
                  <dd>{settings.maxStrikes}</dd>
                </div>
                <div>
                  <dt>Strike Penalty</dt>
                  <dd>{formatDurationMs(settings.strikePenaltyMs)}</dd>
                </div>
                <div>
                  <dt>New Sessions</dt>
                  <dd>{settings.acceptingSessions ? 'Accepting' : 'Paused'}</dd>
                </div>
              </dl>

              <div className="booth-module-list">
                {catalog.map((entry) => {
                  const isActive = settings.activeModuleTypes.includes(entry.moduleType);
                  return (
                    <span
                      key={entry.moduleType}
                      className={`booth-pill ${isActive ? 'booth-status-approved' : ''}`}
                    >
                      {entry.label}: {isActive ? 'Active' : 'Inactive'}
                    </span>
                  );
                })}
              </div>

              <div className="booth-actions">
                <button type="button" className="booth-btn booth-btn-primary" onClick={handleStartRound}>
                  Start Demo Round
                </button>
                <button type="button" className="booth-btn" onClick={handleToggleAccepting}>
                  {settings.acceptingSessions ? 'Pause New Sessions' : 'Resume New Sessions'}
                </button>
                <button type="button" className="booth-btn" onClick={handleResetSpectator}>
                  Reset Spectator to Idle
                </button>
                <button type="button" className="booth-btn booth-btn-danger" onClick={handleResetEvent}>
                  Reset Event
                </button>
              </div>
            </>
          )}

          <h3>Active Sessions ({activeSessions.length})</h3>
          {activeSessions.length === 0 ? (
            <p className="booth-muted">No active sessions right now.</p>
          ) : (
            <table className="booth-table">
              <thead>
                <tr>
                  <th>Session</th>
                  <th>Player</th>
                  <th>Difficulty</th>
                  <th>Progress</th>
                  <th>Strikes</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {activeSessions.map((session) => (
                  <tr key={session.sessionId}>
                    <td><code>{session.sessionId}</code></td>
                    <td>{session.playerName}</td>
                    <td>{session.difficulty}</td>
                    <td>{session.solvedModules} / {session.totalModules}</td>
                    <td>{session.strikes} / {session.maxStrikes}</td>
                    <td>
                      <button
                        type="button"
                        className="booth-btn"
                        onClick={() => handleResetSession(session.sessionId)}
                      >
                        Reset Session
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      ) : null}

      {activeTab === 'rewards' ? (
        <RewardsOverview
          inventory={inventory}
          claims={claims}
          busyClaimId={busyClaimId}
          onConfirmClaim={handleConfirmClaim}
        />
      ) : null}

      {activeTab === 'offline' ? (
        <section className="booth-section">
          <h2>Offline QR Result Imports</h2>
          {offlineResults.length === 0 ? (
            <p className="booth-muted">No offline imports queued.</p>
          ) : (
            <table className="booth-table">
              <thead>
                <tr>
                  <th>Session</th>
                  <th>Player</th>
                  <th>Difficulty</th>
                  <th>Claimed Score</th>
                  <th>Status</th>
                  <th>Review</th>
                </tr>
              </thead>
              <tbody>
                {offlineResults.map((entry) => (
                  <tr key={entry.importId}>
                    <td><code>{entry.sessionId}</code></td>
                    <td>{entry.playerName}</td>
                    <td>{entry.difficulty}</td>
                    <td>{formatDurationMs(entry.claimedScoreMs)}</td>
                    <td>
                      <span className={`booth-status booth-status-${entry.status}`}>{entry.status}</span>
                    </td>
                    <td>
                      {entry.status === 'pending' ? (
                        <div className="booth-actions">
                          <button
                            type="button"
                            className="booth-btn booth-btn-primary"
                            onClick={() => handleApproveOffline(entry.importId)}
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            className="booth-btn booth-btn-danger"
                            onClick={() => handleRejectOffline(entry.importId)}
                          >
                            Reject
                          </button>
                        </div>
                      ) : (
                        <span className="booth-muted">{entry.reason ?? 'Reviewed'}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      ) : null}

      {activeTab === 'stats' ? (
        <section className="booth-section">
          <h2>Event Statistics</h2>
          {!stats ? (
            <p className="booth-muted">Loading statistics...</p>
          ) : (
            <dl className="booth-kv">
              <div>
                <dt>Total Rounds</dt>
                <dd>{stats.totalRounds}</dd>
              </div>
              <div>
                <dt>Solved</dt>
                <dd>{stats.solvedRounds}</dd>
              </div>
              <div>
                <dt>Failed</dt>
                <dd>{stats.failedRounds}</dd>
              </div>
              <div>
                <dt>Success Rate</dt>
                <dd>{Math.round(stats.successRate * 100)}%</dd>
              </div>
              <div>
                <dt>Avg Completion</dt>
                <dd>{stats.averageCompletionMs !== null ? formatDurationMs(stats.averageCompletionMs) : '—'}</dd>
              </div>
              <div>
                <dt>Repeat Plays</dt>
                <dd>{stats.repeatPlays}</dd>
              </div>
            </dl>
          )}
        </section>
      ) : null}
    </div>
  );
}
