import { PlayerEventGate, PlayerSetupScreen } from '../game/index.js';

export function PlayPage() {
  return (
    <PlayerEventGate>
      {(event) => <PlayerSetupScreen eventId={event.eventId} eventName={event.eventName} />}
    </PlayerEventGate>
  );
}
