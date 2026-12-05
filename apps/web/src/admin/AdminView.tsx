import { useCallback, useEffect, useState } from 'react';
import { AdminLogin } from './AdminLogin';
import { EventSettingsPanel } from './EventSettingsPanel';
import type {
  AdminAuthState,
  AdminLoginResult,
  BoothAdapter,
  DraftEventSettings,
  EventStats,
  EventSummary,
  ModuleCatalogEntry,
  OfflineResultImport,
  RewardClaim,
  RewardInventorySummary,
  RewardPolicyUpdate,
  SpectatorSessionSummary,
} from './booth-contract';
import { formatDurationMs } from './format-ms';
import { defaultBoothAdapter } from './mock-booth-adapter';
import { RewardsOverview } from './rewards';
import jetbrainsMonoWhite from '../spectator/assets/jetbrains-mono-white.svg';
import './admin.css';

type AdminTab = 'settings' | 'rewards' | 'offline' | 'stats';

export interface AdminViewProps {
  readonly adapter?: BoothAdapter;
  readonly initialAuthenticated?: boolean;
}

export function AdminView({
  adapter = defaultBoothAdapter,
  initialAuthenticated = false,
}: AdminViewProps) {
  const [authState, setAuthState] = useState<AdminAuthState>({
    authenticated: initialAuthenticated,
    expiresAtMs: null,
  });
  const [activeTab, setActiveTab] = useState<AdminTab>('settings');
  const [events, setEvents] = useState<readonly EventSummary[]>([]);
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
        nextEvents,
        nextSettings,
        nextCatalog,
        snapshot,
        nextInventory,
        nextClaims,
        nextOffline,
        nextStats,
      ] = await Promise.all([
        adapter.listEvents(),
        adapter.getSettings(),
        adapter.getModuleCatalog(),
        adapter.getSpectatorSnapshot(),
        adapter.getRewardInventory(),
        adapter.getRewardClaims(),
        adapter.getOfflineResults(),
        adapter.getEventStats(),
      ]);
      setEvents(nextEvents);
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
    let active = true;
    adapter
      .getAuthState()
      .then((nextAuth) => {
        if (!active) {
          return;
        }
        setAuthState(nextAuth);
        if (nextAuth.authenticated) {
          void loadAll();
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setErrorMessage(error instanceof Error ? error.message : 'Failed to check admin auth');
        }
      });

    return () => {
      active = false;
    };
  }, [adapter, loadAll]);

  async function handleLogin(password: string): Promise<AdminLoginResult> {
    const result = await adapter.loginAdmin(password);
    if (result.ok) {
      const nextAuth = await adapter.getAuthState();
      setAuthState(nextAuth);
      await loadAll();
    }
    return result;
  }

  async function handleLogout() {
    await adapter.logoutAdmin();
    const nextAuth = await adapter.getAuthState();
    setAuthState(nextAuth);
    setErrorMessage(null);
  }

  async function runAction(action: () => Promise<unknown>, fallbackError: string) {
    try {
      setErrorMessage(null);
      await action();
      await loadAll();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : fallbackError);
    }
  }

  async function handleSelectEvent(eventId: string) {
    await runAction(() => adapter.selectEvent(eventId), 'Failed to switch event');
  }

  async function handleCreateEvent(eventName: string) {
    await runAction(() => adapter.createEvent(eventName), 'Failed to create event');
  }

  async function handleSaveSettings(patch: Omit<DraftEventSettings, 'eventId'>) {
    await runAction(() => adapter.updateSettings(patch), 'Failed to save event settings');
  }

  async function handleStartRound() {
    await runAction(() => adapter.startRound(), 'Failed to start round');
  }

  async function handleToggleAccepting() {
    if (!settings) {
      return;
    }
    await runAction(
      () => adapter.updateSettings({ acceptingSessions: !settings.acceptingSessions }),
      'Failed to update session intake',
    );
  }

  async function handleResetSession(sessionId: string) {
    await runAction(() => adapter.resetSession(sessionId), 'Failed to reset session');
  }

  async function handleResetSpectator() {
    await runAction(() => adapter.resetSpectator(), 'Failed to reset spectator');
  }

  async function handleCloseEvent(eventId: string) {
    await runAction(() => adapter.closeEvent(eventId), 'Failed to close event');
  }

  async function handleUpdateRewardPolicy(update: RewardPolicyUpdate) {
    await runAction(() => adapter.updateRewardConfig(update), 'Failed to update reward policy');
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
    await runAction(() => adapter.approveOfflineResult(importId), 'Failed to approve offline result');
  }

  async function handleRejectOffline(importId: string) {
    await runAction(
      () => adapter.rejectOfflineResult(importId, 'Rejected during admin review'),
      'Failed to reject offline result',
    );
  }

  if (!authState.authenticated) {
    return (
      <AdminLogin
        isMock={adapter.isMock}
        mockPasswordHint={authState.mockPasswordHint}
        onLogin={handleLogin}
      />
    );
  }

  return (
    <div className="booth-shell">
      <div className="jb-spectrum-bar" />
      <div className="booth-content">
        <header className="booth-header">
          <div className="booth-header-brand">
            <img src={jetbrainsMonoWhite} alt="JetBrains" className="jb-brand-logo-compact" />
            <div>
              <h1>Booth Admin</h1>
              {settings ? (
                <span className="booth-muted">
                  {settings.eventName} ({settings.eventId})
                </span>
              ) : null}
            </div>
          </div>
          <div className="booth-inline-actions">
            {adapter.isMock ? <span className="booth-mock-banner">DEV MOCK DATA</span> : null}
            <button type="button" className="booth-btn" onClick={() => void handleLogout()}>
              Sign Out
            </button>
          </div>
        </header>

      {errorMessage ? (
        <div className="booth-error" role="alert">
          {errorMessage}
        </div>
      ) : null}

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
        <EventSettingsPanel
          events={events}
          settings={settings}
          catalog={catalog}
          activeSessions={activeSessions}
          onSelectEvent={handleSelectEvent}
          onCreateEvent={handleCreateEvent}
          onSaveSettings={handleSaveSettings}
          onStartRound={handleStartRound}
          onToggleAccepting={handleToggleAccepting}
          onResetSession={handleResetSession}
          onResetSpectator={handleResetSpectator}
          onCloseEvent={handleCloseEvent}
        />
      ) : null}

      {activeTab === 'rewards' ? (
        <RewardsOverview
          inventory={inventory}
          claims={claims}
          busyClaimId={busyClaimId}
          onUpdatePolicy={handleUpdateRewardPolicy}
          onConfirmClaim={(claimId) => void handleConfirmClaim(claimId)}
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
                    <td>
                      <code>{entry.sessionId}</code>
                    </td>
                    <td>{entry.playerName}</td>
                    <td>{entry.difficulty}</td>
                    <td>{formatDurationMs(entry.claimedScoreMs)}</td>
                    <td>
                      <span className={`booth-status booth-status-${entry.status}`}>{entry.status}</span>
                    </td>
                    <td>
                      {entry.status === 'pending' ? (
                        <div className="booth-inline-actions">
                          <button
                            type="button"
                            className="booth-btn booth-btn-primary"
                            onClick={() => void handleApproveOffline(entry.importId)}
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            className="booth-btn booth-btn-danger"
                            onClick={() => void handleRejectOffline(entry.importId)}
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
    </div>
  );
}
