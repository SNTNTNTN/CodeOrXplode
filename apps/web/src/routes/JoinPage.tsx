import { useParams } from 'react-router';
import { PlayerEventGate, PlayerSetupScreen } from '../game/index.js';

export function JoinPage() {
  const { code = '' } = useParams();
  return (
    <PlayerEventGate>
      {(event) => <PlayerSetupScreen key={`${event.eventId}:${code}`} eventId={event.eventId} eventName={event.eventName} initialJoinCode={code} />}
    </PlayerEventGate>
  );
}
