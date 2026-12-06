import { PlayerEventGate, StartScreen } from '../game/index.js';

export function HomePage() {
  return (
    <PlayerEventGate>
      {(event) => <StartScreen eventId={event.eventId} eventName={event.eventName} />}
    </PlayerEventGate>
  );
}
