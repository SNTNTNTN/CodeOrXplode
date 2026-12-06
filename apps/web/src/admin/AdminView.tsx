import { useCallback, useEffect, useState } from 'react';
import { AdminLogin } from './AdminLogin';
import { EventSelectorBar } from './EventSelectorBar';
import { EventSettingsPanel } from './EventSettingsPanel';
import { OfflineResultsPanel } from './OfflineResultsPanel';
import type {
  AdminAuthState,
  AdminLoginResult,
  BoothAdapter,
  DraftEventSettings,
  EventStats,
  EventSummary,
  ModuleCatalogEntry,
  NewRewardInput,
  OfflineResultImport,
  RewardClaim,
  RewardInventorySummary,
  RewardPolicyUpdate,
  SessionResultImport,
  SpectatorSessionSummary,
} from './booth-contract';
import { subscribeAdminAuthChanges } from './admin-session-storage';
import { buildSpectatorEventPath } from './event-query';
import { formatDurationMs } from './format-ms';
import { defaultBoothAdapter } from './live-booth-adapter';
import { RewardsOverview } from './rewards';
import { EventStatsPanel } from './stats';
import { useDevNavToggle } from './useDevNavToggle';
import { LeaderboardView } from '../leaderboard/LeaderboardView';
import jetbrainsMonoWhite from '../spectator/assets/jetbrains-mono-white.svg';
import './admin.css';

type AdminTab = 'settings' | 'rewards' | 'offline' | 'leaderboard' | 'stats';

type QrImportState =
  | { readonly kind: 'working' }
  | { readonly kind: 'done'; readonly result: SessionResultImport }
  | { readonly kind: 'failed'; readonly message: string };

const IMPORT_HASH_PREFIX = '#import=';

function takeImportCode(): string | null {
  if (typeof window === 'undefined' || !window.location.hash.startsWith(IMPORT_HASH_PREFIX)) {
    return null;
  }
  const code = decodeURIComponent(window.location.hash.slice(IMPORT_HASH_PREFIX.length));
  window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
  return code || null;
}

function describeImport(result: SessionResultImport): string {
  const outcome = result.status === 'solved' ? 'Defused' : result.status === 'failed' ? 'Exploded' : result.status;
  const score = result.status === 'solved' && result.scoreMs !== null ? ` · score ${formatDurationMs(result.scoreMs)}` : '';
  return `${result.playerName}: ${outcome} · solved ${result.solvedCount}/${result.totalCount} · strikes ${result.strikes}${score}`;
}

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
  const [qrImport, setQrImport] = useState<QrImportState | null>(null);
  const [showDevNav] = useDevNavToggle(false);

  const syncAuthStateOnError = useCallback(async () => {
    try {
      const nextAuth = await adapter.getAuthState();
      if (!nextAuth.authenticated) {
        setAuthState(nextAuth);
      }
    } catch {
      return;
    }
  }, [adapter]);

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
      await syncAuthStateOnError();
      setErrorMessage(error instanceof Error ? error.message : 'Failed to load booth data');
    }
  }, [adapter, syncAuthStateOnError]);

  useEffect(() => {
    let active = true;
    let wasAuthenticated = false;

    const refreshAuth = () => {
      adapter
        .getAuthState()
        .then((nextAuth) => {
          if (!active) {
            return;
          }
          setAuthState(nextAuth);
          if (nextAuth.authenticated && !wasAuthenticated) {
            void loadAll();
          }
          wasAuthenticated = nextAuth.authenticated;
        })
        .catch((error: unknown) => {
          if (active) {
            setErrorMessage(error instanceof Error ? error.message : 'Failed to check admin auth');
          }
        });
    };

    refreshAuth();
    const unsubscribe = subscribeAdminAuthChanges(refreshAuth);

    return () => {
      active = false;
      unsubscribe();
    };
  }, [adapter, loadAll]);

  useEffect(() => {
    if (!authState.authenticated) {
      return;
    }
    const code = takeImportCode();
    if (!code) {
      return;
    }
    setQrImport({ kind: 'working' });
    adapter.importSessionResult(code).then(
      (result) => {
        setQrImport({ kind: 'done', result });
        void loadAll();
      },
      (error: unknown) => setQrImport({ kind: 'failed', message: error instanceof Error ? error.message : 'Failed to import the result' }),
    );
  }, [adapter, authState.authenticated, loadAll]);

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
      await syncAuthStateOnError();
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

  async function handleCreateReward(input: NewRewardInput) {
    try {
      setErrorMessage(null);
      await adapter.createReward(input);
      await loadAll();
    } catch (error) {
      await syncAuthStateOnError();
      throw error;
    }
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
      await syncAuthStateOnError();
      setErrorMessage(error instanceof Error ? error.message : 'Failed to confirm claim');
    } finally {
      setBusyClaimId(null);
    }
  }

  async function handleImportOffline(rawPayload: string): Promise<OfflineResultImport> {
    setErrorMessage(null);
    const imported = await adapter.importOfflineResult(rawPayload);
    await loadAll();
    return imported;
  }

  async function handleApproveOffline(importId: string) {
    await runAction(() => adapter.approveOfflineResult(importId), 'Failed to approve offline result');
  }

  async function handleRejectOffline(importId: string, reason: string) {
    await runAction(
      () => adapter.rejectOfflineResult(importId, reason),
      'Failed to reject offline result',
    );
  }

  async function handleExportCsv(): Promise<string> {
    return adapter.exportStatsCsv();
  }

  if (!authState.authenticated) {
    return (
      <AdminLogin
        isMock={adapter.isMock}
        mockPasswordHint={authState.mockPasswordHint}
        showDevNav={showDevNav}
        onLogin={handleLogin}
      />
    );
  }

  const pendingOfflineCount = offlineResults.filter((entry) => entry.status === 'pending').length;

  return (
    <div className={`booth-shell ${showDevNav ? 'booth-shell-with-nav' : ''}`}>
      <div className="jb-spectrum-bar" />

      <header className="booth-topbar">
        <div className="booth-topbar-brand">
          <img src={jetbrainsMonoWhite} alt="JetBrains" className="booth-logo" />
          <span className="booth-divider" aria-hidden="true" />
          <h1>Booth Admin</h1>
          {settings ? (
            <span className="booth-event-meta">
              {settings.eventName} · <code>{settings.eventId}</code>
            </span>
          ) : null}
        </div>

        <div className="booth-inline-actions">
          {!import.meta.env.PROD && adapter.isMock ? (
            <span className="booth-mock-banner">DEV MOCK DATA</span>
          ) : (
            <span className="booth-live-banner">LIVE API</span>
          )}
          <a
            className="booth-btn"
            href={settings ? buildSpectatorEventPath(settings.eventId) : '/spectator'}
            target="_blank"
            rel="noreferrer"
          >
            Open Spectator
          </a>
          <button type="button" className="booth-btn" onClick={() => void handleLogout()}>
            Sign Out
          </button>
        </div>
      </header>

      <div className="booth-content">
        {errorMessage ? (
          <div className="booth-error" role="alert">
            {errorMessage}
          </div>
        ) : null}
        {qrImport?.kind === 'working' ? <div className="booth-success" role="status">Importing the scanned result…</div> : null}
        {qrImport?.kind === 'done' ? (
          <div className="booth-success" role="status">Result recorded from QR code. {describeImport(qrImport.result)}</div>
        ) : null}
        {qrImport?.kind === 'failed' ? (
          <div className="booth-error" role="alert">The scanned result could not be recorded: {qrImport.message}</div>
        ) : null}

        <EventSelectorBar
          events={events}
          settings={settings}
          onSelectEvent={handleSelectEvent}
          onCreateEvent={handleCreateEvent}
        />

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
            {pendingOfflineCount > 0 ? (
              <span className="booth-tab-count">{pendingOfflineCount}</span>
            ) : null}
          </button>
          <button
            type="button"
            className={`booth-tab ${activeTab === 'leaderboard' ? 'booth-tab-active' : ''}`}
            onClick={() => setActiveTab('leaderboard')}
          >
            Leaderboard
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
            onCreateReward={handleCreateReward}
            onUpdatePolicy={handleUpdateRewardPolicy}
            onConfirmClaim={(claimId) => void handleConfirmClaim(claimId)}
          />
        ) : null}

        {activeTab === 'offline' ? (
          <OfflineResultsPanel
            entries={offlineResults}
            onImportPayload={handleImportOffline}
            onApprove={handleApproveOffline}
            onReject={handleRejectOffline}
          />
        ) : null}

        {activeTab === 'leaderboard' ? (
          <LeaderboardView
            key={settings?.eventId ?? 'none'}
            adapter={adapter}
            initialEventId={settings?.eventId}
            embedded
          />
        ) : null}

        {activeTab === 'stats' ? (
          <EventStatsPanel stats={stats} onExportCsv={handleExportCsv} />
        ) : null}
      </div>
    </div>
  );
}
