import { THEME } from '@codeorxplode/ui';
import type { OfflineRoundSource, OnlineRoundSource, RoundSource } from '../round/round-bootstrap.js';
import { clearActiveRounds } from '../round/round-storage.js';
import { useOfflineRound } from '../round/useOfflineRound.js';
import { useOnlineRound } from '../round/useOnlineRound.js';
import { useOfflinePreparation } from '../round/useRoundSource.js';
import { GameScreen, type GameScreenProps } from './GameScreen.js';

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
    <p role={message ? 'alert' : 'status'} style={{ margin: 16, color: message ? THEME.danger : THEME.textMuted }}>
      {message ?? 'Preparing the round…'}
    </p>
  );
}
