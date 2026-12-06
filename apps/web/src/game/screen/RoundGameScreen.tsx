import { useEffect } from 'react';
import { useNavigate } from 'react-router';
import { buildResultPath } from '../player-paths.js';
import type { OfflineRoundSource, OnlineRoundSource, RoundSource } from '../round/round-bootstrap.js';
import { clearActiveRounds } from '../round/round-storage.js';
import { useOfflineRound } from '../round/useOfflineRound.js';
import { useOnlineRound } from '../round/useOnlineRound.js';
import { useOfflinePreparation } from '../round/useRoundSource.js';
import { PlayerShell } from '../PlayerShell.js';
import { GameScreen, type GameScreenProps } from './GameScreen.js';
import './game-screen.css';

type ScreenOptions = Omit<GameScreenProps, 'controller' | 'preparation' | 'onPlayAgain'>;

function OnlineGameScreen({ source, ...options }: ScreenOptions & { readonly source: OnlineRoundSource }) {
  const controller = useOnlineRound({
    storage: source.storage,
    api: source.api,
    sessionId: source.sessionId,
    token: source.token,
    session: source.session,
    receivedAt: source.receivedAt,
    initialPending: source.pending,
    clock: options.clock,
  });
  const preparation = useOfflinePreparation(source.storage, source.ticketRequest);
  const navigate = useNavigate();
  const serverFinished =
    controller.connection === 'online' && (controller.model.status === 'solved' || controller.model.status === 'failed');

  useEffect(() => {
    if (!serverFinished) {
      return;
    }
    let cancelled = false;
    void clearActiveRounds(source.storage)
      .catch(() => undefined)
      .then(() => {
        if (!cancelled) navigate(buildResultPath(source.sessionId, options.eventId), { replace: true });
      });
    return () => {
      cancelled = true;
    };
  }, [serverFinished, navigate, source.storage, source.sessionId, options.eventId]);

  return <GameScreen {...options} controller={controller} preparation={preparation} onPlayAgain={() => void clearActiveRounds(source.storage)} />;
}

function OfflineGameScreen({ source, ...options }: ScreenOptions & { readonly source: OfflineRoundSource }) {
  const controller = useOfflineRound({
    storage: source.storage,
    record: source.record,
    ticket: source.ticket,
    result: source.result,
    synced: source.synced,
    clock: options.clock,
  });
  return <GameScreen {...options} controller={controller} onPlayAgain={() => void clearActiveRounds(source.storage)} />;
}

export function RoundGameScreen({ source, ...options }: ScreenOptions & { readonly source: RoundSource }) {
  return source.kind === 'online'
    ? <OnlineGameScreen key={source.sessionId} source={source} {...options} />
    : <OfflineGameScreen key={source.record.sessionId} source={source} {...options} />;
}

export function RoundLoading({ message }: { readonly message: string | null }) {
  return (
    <PlayerShell>
      <p role={message ? 'alert' : 'status'} className="player-section player-label game-loading" data-error={message !== null}>
        {message ?? 'Preparing the round…'}
      </p>
    </PlayerShell>
  );
}
