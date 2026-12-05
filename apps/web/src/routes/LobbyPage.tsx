import { useParams, useSearchParams } from 'react-router';
import { LOBBY_PARTICIPANT_PARAM, LobbyScreen } from '../game/index.js';

export function LobbyPage() {
  const { sessionId = '' } = useParams();
  const [searchParams] = useSearchParams();
  return <LobbyScreen key={sessionId} sessionId={sessionId} participantId={searchParams.get(LOBBY_PARTICIPANT_PARAM)} />;
}
