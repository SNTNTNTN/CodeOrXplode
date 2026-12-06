import { useParams, useSearchParams } from 'react-router';
import { LOBBY_PARTICIPANT_PARAM, LobbyScreen, PlayerEventGate } from '../game/index.js';

export function LobbyPage() {
  const { sessionId = '' } = useParams();
  const [searchParams] = useSearchParams();
  return (
    <PlayerEventGate>
      {(event) => (
        <LobbyScreen
          key={`${event.eventId}:${sessionId}`}
          eventId={event.eventId}
          sessionId={sessionId}
          participantId={searchParams.get(LOBBY_PARTICIPANT_PARAM)}
        />
      )}
    </PlayerEventGate>
  );
}
