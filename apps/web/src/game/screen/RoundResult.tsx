import { THEME } from '@codeorxplode/ui';
import { Link } from 'react-router';
import {
  OfflineResultExportView,
  type OfflineResultExport,
  type OfflineResultSyncStatus,
} from '../../offline/index.js';
import { PLAYER_PATHS } from '../player-paths.js';
import { formatRemainingTime, type GameRoundView, type RoundMode } from '../round/game-round.js';

const FAILURE_MESSAGES: Readonly<Record<'expired' | 'max-strikes', string>> = {
  expired: 'The timer ran out.',
  'max-strikes': 'Too many strikes.',
};

export interface RoundResultProps {
  readonly view: GameRoundView;
  readonly mode: RoundMode;
  readonly offlineResult: OfflineResultExport | null;
  readonly offlineSyncStatus?: OfflineResultSyncStatus;
  readonly offlineSyncError?: string | null;
  readonly onRetryOfflineSync?: () => void;
  readonly resultError: string | null;
  readonly onPlayAgain: () => void;
}

function ResultRecording({
  mode,
  view,
  offlineResult,
  offlineSyncStatus = 'pending',
  offlineSyncError = null,
  onRetryOfflineSync,
  resultError,
}: Omit<RoundResultProps, 'onPlayAgain'>) {
  if (mode === 'practice') {
    return <p style={{ margin: 0, color: THEME.textMuted }}>Practice round. This result is not recorded.</p>;
  }
  if (mode === 'online') {
    return (
      <p style={{ margin: 0, color: THEME.textMuted }}>
        {view.awaitingConfirmation ? 'Waiting for the server to confirm the result…' : 'Result saved on the booth server.'}
      </p>
    );
  }
  if (resultError) {
    return <p role="alert" style={{ margin: 0, color: THEME.danger }}>The offline result could not be saved: {resultError}</p>;
  }
  if (offlineSyncStatus === 'uploaded') {
    return (
      <p style={{ margin: 0, color: THEME.success, fontWeight: 600 }}>
        Result uploaded — waiting for booth staff approval.
      </p>
    );
  }
  if (!offlineResult) {
    return <p style={{ margin: 0, color: THEME.textMuted }}>Saving the offline result…</p>;
  }
  return (
    <>
      <p className="cox-offline-pending" style={{ margin: 0, color: THEME.warning, fontWeight: 600 }}>
        {offlineSyncStatus === 'syncing'
          ? 'Syncing offline result to the booth server…'
          : 'Waiting for connection to upload result automatically.'}
      </p>
      <OfflineResultExportView
        result={offlineResult}
        syncStatus={offlineSyncStatus}
        syncError={offlineSyncError}
        onRetrySync={onRetryOfflineSync}
      />
    </>
  );
}

export function RoundResult({
  view,
  mode,
  offlineResult,
  offlineSyncStatus,
  offlineSyncError,
  onRetryOfflineSync,
  resultError,
  onPlayAgain,
}: RoundResultProps) {
  const solved = view.status === 'solved';
  const failureMessage = view.reason === 'expired' || view.reason === 'max-strikes' ? FAILURE_MESSAGES[view.reason] : null;

  return (
    <section
      className="cox-round-result"
      role="alert"
      aria-label="Round result"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
        padding: 16,
        borderRadius: 12,
        border: `1px solid ${solved ? THEME.success : THEME.danger}`,
        background: THEME.surface,
      }}
    >
      <h2 style={{ margin: 0, fontFamily: THEME.fontMono, color: solved ? THEME.success : THEME.danger }}>
        {solved ? 'Device defused' : 'Device exploded'}
      </h2>
      {failureMessage ? <p style={{ margin: 0 }}>{failureMessage}</p> : null}
      <p style={{ margin: 0, fontFamily: THEME.fontMono }}>
        Solved {view.solvedCount}/{view.totalCount} · Strikes {view.strikes}
        {solved && view.scoreMs !== null ? ` · Score ${formatRemainingTime(view.scoreMs)}` : ''}
      </p>
      <ResultRecording
        mode={mode}
        view={view}
        offlineResult={offlineResult}
        offlineSyncStatus={offlineSyncStatus}
        offlineSyncError={offlineSyncError}
        onRetryOfflineSync={onRetryOfflineSync}
        resultError={resultError}
      />
      <Link to={PLAYER_PATHS.setup} onClick={onPlayAgain} style={{ display: 'inline-flex', alignItems: 'center', minHeight: 44, fontWeight: 600 }}>
        Play again
      </Link>
    </section>
  );
}
