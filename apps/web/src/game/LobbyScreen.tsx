import { PlayerScreen } from '@codeorxplode/ui';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { findParticipant } from './lobby-state.js';
import { LobbyView } from './LobbyView.js';
import { MockAdapterNotice } from './MockAdapterNotice.js';
import { buildEventPath, PLAYER_PATHS, type GameNavigationState } from './player-paths.js';
import { useSessionAdapter } from './session/SessionAdapterProvider.js';
import { SessionAdapterError, type PlayerSession } from './session/session-types.js';

export interface LobbyScreenProps {
  readonly eventId: string;
  readonly sessionId: string;
  readonly participantId: string | null;
}

type LoadState =
  | { readonly kind: 'loading' }
  | { readonly kind: 'missing'; readonly message: string }
  | { readonly kind: 'ready'; readonly session: PlayerSession };

function describeError(error: unknown): string {
  return error instanceof SessionAdapterError ? error.message : 'Could not reach the game session. Try again.';
}

export function LobbyScreen({ eventId, sessionId, participantId }: LobbyScreenProps) {
  const adapter = useSessionAdapter();
  const navigate = useNavigate();
  const [state, setState] = useState<LoadState>({ kind: 'loading' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const unsubscribe = adapter.subscribe(sessionId, (session) => {
      if (active) {
        setState({ kind: 'ready', session });
      }
    });
    adapter.getSession(sessionId).then(
      (session) => active && setState({ kind: 'ready', session }),
      (loadError: unknown) => active && setState({ kind: 'missing', message: describeError(loadError) }),
    );
    return () => {
      active = false;
      unsubscribe();
    };
  }, [adapter, sessionId]);

  const runAction = async (action: () => Promise<PlayerSession>) => {
    setBusy(true);
    setError(null);
    try {
      const session = await action();
      setState({ kind: 'ready', session });
      return session;
    } catch (actionError) {
      setError(describeError(actionError));
      return null;
    } finally {
      setBusy(false);
    }
  };

  if (state.kind !== 'ready') {
    return (
      <PlayerScreen title="Round setup">
        <p role={state.kind === 'missing' ? 'alert' : 'status'} style={{ margin: 0 }}>
          {state.kind === 'missing' ? state.message : 'Loading session…'}
        </p>
        {state.kind === 'missing' ? (
          <Link to={buildEventPath(PLAYER_PATHS.setup, eventId)} style={{ display: 'inline-flex', alignItems: 'center', minHeight: 44 }}>
            Start a new round
          </Link>
        ) : null}
      </PlayerScreen>
    );
  }

  const viewer = findParticipant(state.session, participantId);

  return (
    <PlayerScreen title="Round setup" subtitle="Get everyone ready, then start the timer.">
      <MockAdapterNotice adapter={adapter} />
      <LobbyView
        eventId={eventId}
        session={state.session}
        participantId={participantId}
        busy={busy}
        error={error}
        onToggleReady={() => {
          if (viewer) {
            void runAction(() => adapter.setReady(sessionId, viewer.participantId, !viewer.ready));
          }
        }}
        onStart={() => {
          if (viewer) {
            void runAction(() => adapter.startRound(sessionId, viewer.participantId)).then((session) => {
              if (session?.status === 'started') {
                const state: GameNavigationState = { fresh: true, nickname: viewer.nickname };
                navigate(buildEventPath(PLAYER_PATHS.game, eventId), { state });
              }
            });
          }
        }}
      />
    </PlayerScreen>
  );
}
