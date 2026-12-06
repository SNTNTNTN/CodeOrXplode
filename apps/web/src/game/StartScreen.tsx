import { Link } from 'react-router';
import { buildEventPath, PLAYER_PATHS } from './player-paths.js';
import { PlayerShell, TimerText } from './PlayerShell.js';
import './start-screen.css';

const STEPS = ['Pick a nickname', 'Get ready', 'Defuse all modules before time runs out'] as const;

export interface StartScreenProps {
  readonly eventId: string;
  readonly eventName?: string;
}

export function StartScreen({ eventId, eventName }: StartScreenProps) {
  return (
    <PlayerShell>
      <section className="player-section start-screen-hero" aria-labelledby="start-title">
        {eventName ? <p className="player-label">{eventName}</p> : null}
        <h1 id="start-title" className="start-screen-headline">
          Can you defuse the bomb?
        </h1>
        <p className="start-screen-subline">Beat the clock on your phone · ~90s challenge · Win JetBrains swag</p>
        <p className="player-timer start-screen-timer" aria-label="90 second challenge">
          <span aria-hidden="true">
            <TimerText text="01:30" />
          </span>
        </p>
      </section>

      <section className="player-section" aria-labelledby="start-steps-title">
        <h2 id="start-steps-title" className="player-label">
          How it works
        </h2>
        <ol className="start-screen-steps">
          {STEPS.map((step, index) => (
            <li key={step} className="start-screen-step">
              <span className="start-screen-step-number">{String(index + 1).padStart(2, '0')}</span>
              <span>{step}</span>
            </li>
          ))}
        </ol>
      </section>

      <nav aria-label="Start" className="player-section start-screen-actions">
        <Link to={buildEventPath(PLAYER_PATHS.setup, eventId)} className="player-button">
          Start playing
        </Link>
      </nav>
    </PlayerShell>
  );
}
