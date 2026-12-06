import { Link } from 'react-router';
import {
  OfflineResultExportView,
  type OfflineResultExport,
  type OfflineResultSyncStatus,
} from '../../offline/index.js';
import { buildEventPath, PLAYER_PATHS } from '../player-paths.js';
import { formatRemainingTime, type GameRoundView, type RoundMode } from '../round/game-round.js';
import { OfflineResultQr } from './OfflineResultQr.js';

const FAILURE_MESSAGES: Readonly<Record<'expired' | 'max-strikes', string>> = {
  expired: 'The timer ran out.',
  'max-strikes': 'Too many strikes.',
};

export interface RoundResultProps {
  readonly eventId?: string;
  readonly view: GameRoundView;
  readonly mode: RoundMode;
  readonly offlineResult: OfflineResultExport | null;
  readonly offlineCode?: string | null;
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
  offlineCode,
  offlineSyncStatus = 'pending',
  offlineSyncError = null,
  onRetryOfflineSync,
  resultError,
}: Omit<RoundResultProps, 'onPlayAgain' | 'eventId'>) {
  if (mode === 'practice') {
    return <p className="game-result-note">Practice round. This result is not recorded.</p>;
  }
  if (mode === 'online') {
    if (offlineCode !== undefined) {
      return <OfflineResultQr code={offlineCode} />;
    }
    return (
      <>
        {resultError ? <p role="alert" className="game-result-note" data-tone="danger">The offline moves could not be synced: {resultError}</p> : null}
        <p className="game-result-note">
          {view.awaitingConfirmation ? 'Waiting for the server to confirm the result…' : 'Result saved on the booth server.'}
        </p>
      </>
    );
  }
  if (resultError) {
    return <p role="alert" className="game-result-note" data-tone="danger">The offline result could not be saved: {resultError}</p>;
  }
  if (offlineSyncStatus === 'uploaded') {
    return (
      <p className="game-result-note" data-tone="success">
        Result uploaded — waiting for booth staff approval.
      </p>
    );
  }
  if (!offlineResult) {
    return <p className="game-result-note">Saving the offline result…</p>;
  }
  return (
    <>
      <p className="game-result-note cox-offline-pending" data-tone="warning">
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
  eventId,
  view,
  mode,
  offlineResult,
  offlineCode,
  offlineSyncStatus,
  offlineSyncError,
  onRetryOfflineSync,
  resultError,
  onPlayAgain,
}: RoundResultProps) {
  const solved = view.status === 'solved';
  const failureMessage = view.reason === 'expired' || view.reason === 'max-strikes' ? FAILURE_MESSAGES[view.reason] : null;
  const playAgainPath = eventId ? buildEventPath(PLAYER_PATHS.setup, eventId) : PLAYER_PATHS.setup;

  return (
    <section
      className="player-section game-result"
      role="alert"
      aria-label="Round result"
      data-solved={solved}
    >
      <h2 className="game-result-title">{solved ? 'Device defused' : 'Device exploded'}</h2>
      {failureMessage ? <p className="game-result-note">{failureMessage}</p> : null}
      <p className="game-result-stats">
        Solved {view.solvedCount}/{view.totalCount} · Strikes {view.strikes}
        {solved && view.scoreMs !== null ? ` · Score ${formatRemainingTime(view.scoreMs)}` : ''}
      </p>
      <ResultRecording
        mode={mode}
        view={view}
        offlineResult={offlineResult}
        offlineCode={offlineCode}
        offlineSyncStatus={offlineSyncStatus}
        offlineSyncError={offlineSyncError}
        onRetryOfflineSync={onRetryOfflineSync}
        resultError={resultError}
      />
      <Link to={playAgainPath} onClick={onPlayAgain} className="player-button">
        Play again
      </Link>
    </section>
  );
}
