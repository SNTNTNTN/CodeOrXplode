import { Link } from 'react-router';
import { formatScoreSeconds } from '../../leaderboard/leaderboard-ranking.js';
import {
  OfflineResultExportView,
  type OfflineResultExport,
  type OfflineResultSyncStatus,
} from '../../offline/index.js';
import { buildEventPath, PLAYER_PATHS } from '../player-paths.js';
import { formatStrikeCount, formatWallClock } from '../result/round-result.js';
import { formatRemainingTime, type ConnectionState, type GameRoundView, type RoundMode } from '../round/game-round.js';

const FAILURE_MESSAGES: Readonly<Record<'expired' | 'max-strikes', string>> = {
  expired: 'The timer ran out.',
  'max-strikes': 'Too many strikes.',
};

export interface RoundResultDetails {
  readonly nickname?: string;
  readonly attempt?: number | null;
  readonly elapsedMs?: number | null;
  readonly endedAtMs?: number | null;
}

export interface RoundResultProps {
  readonly eventId?: string;
  readonly view: GameRoundView;
  readonly mode: RoundMode;
  readonly connection: ConnectionState;
  readonly details: RoundResultDetails;
  readonly offlineResult: OfflineResultExport | null;
  readonly offlineSyncStatus?: OfflineResultSyncStatus;
  readonly offlineSyncError?: string | null;
  readonly onRetryOfflineSync?: () => void;
  readonly resultError: string | null;
  readonly onPlayAgain: () => void;
}

function AttemptNote({ attempt }: { readonly attempt: number | null | undefined }) {
  if (typeof attempt === 'number' && attempt > 1) {
    return (
      <p className="game-result-note" data-tone="warning">
        Attempt #{attempt} · only the first attempt counts for prizes.
      </p>
    );
  }
  return attempt === 1 ? <p className="game-result-note">Attempt #1 · this result counts for prizes.</p> : null;
}

function OfflineResultSheet({ view, details }: { readonly view: GameRoundView; readonly details: RoundResultDetails }) {
  const solved = view.status === 'solved';
  const rows: readonly (readonly [string, string])[] = [
    ['Player', details.nickname ?? '—'],
    ['Result', solved ? 'Defused' : 'Exploded'],
    ...(solved && view.scoreMs !== null ? [['Score', formatScoreSeconds(view.scoreMs)] as const] : []),
    ...(details.elapsedMs !== null && details.elapsedMs !== undefined ? [['Time', formatScoreSeconds(details.elapsedMs)] as const] : []),
    ['Strikes', formatStrikeCount(view.strikes)],
    ['Modules', `${view.solvedCount} / ${view.totalCount}`],
    ...(typeof details.attempt === 'number' ? [['Attempt', `#${details.attempt}`] as const] : []),
    ...(details.endedAtMs !== null && details.endedAtMs !== undefined ? [['Finished at', formatWallClock(new Date(details.endedAtMs))] as const] : []),
  ];
  return (
    <section className="game-result-sheet" aria-label="Offline round result">
      <p className="game-result-note" data-tone="warning">
        No internet connection. Show this screen to the booth staff so they can record your result.
      </p>
      <dl className="game-result-sheet-list">
        {rows.map(([label, value]) => (
          <div key={label} className="game-result-sheet-row">
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <p className="game-result-note">The result is sent automatically as soon as the connection is back.</p>
    </section>
  );
}

function ResultRecording({
  mode,
  view,
  connection,
  details,
  offlineResult,
  offlineSyncStatus = 'pending',
  offlineSyncError = null,
  onRetryOfflineSync,
  resultError,
}: Omit<RoundResultProps, 'onPlayAgain' | 'eventId'>) {
  if (mode === 'practice') {
    return <p className="game-result-note">Practice round. This result is not recorded.</p>;
  }
  if (mode === 'online') {
    if (connection === 'offline') {
      return <OfflineResultSheet view={view} details={details} />;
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

function RoundResultEmblem({ solved }: { readonly solved: boolean }) {
  return (
    <span className="game-result-emblem" aria-hidden="true">
      <svg viewBox="0 0 48 48" width="44" height="44" fill="none" stroke="currentColor" strokeWidth="3.5"
        strokeLinecap="round" strokeLinejoin="round">
        {solved ? (
          <path d="M12 25l8 8 16-18" />
        ) : (
          <path d="M24 5l4.5 10.5L39 10l-4.5 11L45 24l-10.5 4.5L39 39l-10.5-4.5L24 45l-4.5-10.5L9 39l4.5-10.5L3 24l10.5-4.5L9 9l10.5 5.5Z" />
        )}
      </svg>
    </span>
  );
}

function ResultStat({ label, value }: { readonly label: string; readonly value: string }) {
  return (
    <div className="game-result-stat">
      <span className="player-label">{label}</span>
      <span className="game-result-stat-value">{value}</span>
    </div>
  );
}

export function RoundResult({
  eventId,
  view,
  mode,
  connection,
  details,
  offlineResult,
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
      <RoundResultEmblem solved={solved} />
      <h2 className="game-result-title">{solved ? 'Device defused' : 'Device exploded'}</h2>
      {failureMessage ? <p className="game-result-reason">{failureMessage}</p> : null}
      <div className="game-result-stats">
        <ResultStat label="Solved" value={`${view.solvedCount}/${view.totalCount}`} />
        <ResultStat label="Strikes" value={`${view.strikes}/${view.maxStrikes}`} />
        {solved && view.scoreMs !== null ? <ResultStat label="Score" value={formatRemainingTime(view.scoreMs)} /> : null}
      </div>
      {mode === 'practice' ? null : <AttemptNote attempt={details.attempt} />}
      <ResultRecording
        mode={mode}
        view={view}
        connection={connection}
        details={details}
        offlineResult={offlineResult}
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
