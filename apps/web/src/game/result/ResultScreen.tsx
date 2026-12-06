import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { formatScoreSeconds } from '../../leaderboard/leaderboard-ranking.js';
import { buildEventPath, PLAYER_PATHS } from '../player-paths.js';
import { PlayerShell } from '../PlayerShell.js';
import { clearActiveRounds, openRoundStorage } from '../round/round-storage.js';
import {
  fetchRoundResult,
  formatPenaltySeconds,
  formatStrikeCount,
  formatWallClock,
  RoundResultError,
  type RoundResultSummary,
} from './round-result.js';
import './result-screen.css';

type ResultLoadState =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly result: RoundResultSummary }
  | { readonly status: 'error'; readonly message: string; readonly notFound: boolean };

export interface ResultScreenProps {
  readonly sessionId: string;
  readonly eventId?: string | null;
  readonly loadResult?: (sessionId: string) => Promise<RoundResultSummary>;
}

function useWallClock(): string {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);
  return formatWallClock(now);
}

function LiveClock() {
  const time = useWallClock();
  const [hours, minutes, seconds] = time.split(':');
  return (
    <p className="result-live" aria-label={`Live clock ${time}`}>
      <span className="result-live-label">Live</span>
      <span className="result-live-time" aria-hidden="true">
        {hours}
        <span className="result-live-colon">:</span>
        {minutes}
        <span className="result-live-colon">:</span>
        {seconds}
      </span>
    </p>
  );
}

function PlayerName({ nickname }: { readonly nickname: string }) {
  return (
    <p className="result-name">
      <span className="result-pulse" aria-hidden="true" />
      <span className="result-name-text">{nickname}</span>
    </p>
  );
}

function resetActiveRound() {
  void openRoundStorage().then((storage) => clearActiveRounds(storage));
}

function eventScopedPath(pathname: string, eventId: string | null): string {
  return eventId ? buildEventPath(pathname, eventId) : pathname;
}

function PlayAgainLink({ eventId }: { readonly eventId: string | null }) {
  return (
    <Link to={eventScopedPath(PLAYER_PATHS.start, eventId)} className="player-button" onClick={resetActiveRound}>
      Play again
    </Link>
  );
}

function ResultEmblem({ outcome }: { readonly outcome: 'defused' | 'exploded' }) {
  return (
    <span className="result-emblem" aria-hidden="true">
      <svg viewBox="0 0 48 48" width="44" height="44" fill="none" stroke="currentColor" strokeWidth="3.5"
        strokeLinecap="round" strokeLinejoin="round">
        {outcome === 'defused' ? (
          <path d="M12 25l8 8 16-18" />
        ) : (
          <path d="M24 5l4.5 10.5L39 10l-4.5 11L45 24l-10.5 4.5L39 39l-10.5-4.5L24 45l-4.5-10.5L9 39l4.5-10.5L3 24l10.5-4.5L9 9l10.5 5.5Z" />
        )}
      </svg>
    </span>
  );
}

function DefusedResult({ result }: { readonly result: RoundResultSummary }) {
  return (
    <section className="player-section result-card" data-outcome="defused" aria-labelledby="result-title">
      <ResultEmblem outcome="defused" />
      <h1 id="result-title" className="result-status">Device defused</h1>
      <PlayerName nickname={result.nickname} />
      {result.scoreMs !== null ? (
        <div className="result-panel">
          <p className="player-label">Your score</p>
          <p className="result-score">{formatScoreSeconds(result.scoreMs)}</p>
          {result.timeMs !== null ? (
            <p className="result-breakdown">
              {formatScoreSeconds(result.timeMs)} + {formatStrikeCount(result.strikes)}
            </p>
          ) : null}
          <p className="player-label result-breakdown-label">
            Time + strikes × {formatPenaltySeconds(result.strikePenaltyMs)} s
          </p>
        </div>
      ) : null}
      {result.attempt !== null && result.attempt > 1 ? (
        <p className="result-message" data-tone="warning">
          Attempt #{result.attempt} · only the first attempt counts for prizes.
        </p>
      ) : (
        <p className="result-message">Show this screen at the JetBrains booth to pick your prize.</p>
      )}
      <LiveClock />
    </section>
  );
}

function ExplodedResult({ result }: { readonly result: RoundResultSummary }) {
  const clearedPercent = result.totalCount > 0 ? Math.round((result.solvedCount / result.totalCount) * 100) : 0;
  return (
    <>
      <section className="player-section result-card" data-outcome="exploded" aria-labelledby="result-title">
        <ResultEmblem outcome="exploded" />
        <h1 id="result-title" className="result-status">Device exploded</h1>
        <PlayerName nickname={result.nickname} />
        <div className="result-panel">
          <p className="player-label">Modules cleared</p>
          <p className="result-modules-count">
            {result.solvedCount} / {result.totalCount}
          </p>
          <span className="result-progress" aria-hidden="true">
            <span className="result-progress-fill" style={{ width: `${clearedPercent}%` }} />
          </span>
        </div>
        <p className="result-message">Try again!</p>
        <LiveClock />
      </section>
      <nav aria-label="Result actions" className="player-section result-actions">
        <PlayAgainLink eventId={result.eventId} />
      </nav>
    </>
  );
}

function ResultMessage({ title, message, action }: { readonly title: string; readonly message: string; readonly action: ReactNode }) {
  return (
    <>
      <section className="player-section result-card" role="alert" aria-labelledby="result-title">
        <h1 id="result-title" className="player-label">{title}</h1>
        <p className="result-message">{message}</p>
      </section>
      <nav aria-label="Result actions" className="player-section result-actions">{action}</nav>
    </>
  );
}

export function ResultScreen({ sessionId, eventId: linkEventId = null, loadResult = fetchRoundResult }: ResultScreenProps) {
  const [state, setState] = useState<ResultLoadState>({ status: 'loading' });
  const eventId = state.status === 'ready' ? (state.result.eventId ?? linkEventId) : linkEventId;

  const load = useCallback(() => {
    let cancelled = false;
    setState({ status: 'loading' });
    loadResult(sessionId)
      .then((result) => {
        if (!cancelled) setState({ status: 'ready', result });
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setState({
          status: 'error',
          message: error instanceof Error ? error.message : 'The result could not be loaded.',
          notFound: error instanceof RoundResultError && error.notFound,
        });
      });
    return () => {
      cancelled = true;
    };
  }, [loadResult, sessionId]);

  useEffect(() => load(), [load]);

  return (
    <PlayerShell className="result-shell">
      {state.status === 'loading' ? (
        <p role="status" className="player-section player-label">Loading the result…</p>
      ) : null}
      {state.status === 'error' ? (
        <ResultMessage
          title={state.notFound ? 'Result not found' : 'Result unavailable'}
          message={state.message}
          action={state.notFound ? <PlayAgainLink eventId={eventId} /> : (
            <button type="button" className="player-button" onClick={load}>
              Retry
            </button>
          )}
        />
      ) : null}
      {state.status === 'ready' && state.result.outcome === 'defused' ? <DefusedResult result={state.result} /> : null}
      {state.status === 'ready' && state.result.outcome === 'exploded' ? <ExplodedResult result={state.result} /> : null}
      {state.status === 'ready' && state.result.outcome === 'in-progress' ? (
        <ResultMessage
          title="Round in progress"
          message="This round has not ended yet."
          action={(
            <Link to={eventScopedPath(PLAYER_PATHS.game, eventId)} className="player-button">
              Back to the round
            </Link>
          )}
        />
      ) : null}
    </PlayerShell>
  );
}
