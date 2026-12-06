import { Link } from 'react-router';
import jetbrainsMonoWhite from '../spectator/assets/jetbrains-mono-white.svg';
import { PLAYER_PATHS, type GameNavigationState } from './player-paths.js';
import './start-screen.css';

const STEPS = ['Pick a nickname', 'Get ready', 'Defuse all modules before time runs out'] as const;
const NEW_ROUND_STATE: GameNavigationState = { fresh: true, nickname: null };

export function StartScreen() {
  return (
    <div className="start-screen">
      <div className="jb-spectrum-bar" />
      <header className="start-screen-header">
        <img src={jetbrainsMonoWhite} alt="JetBrains" className="start-screen-logo" />
        <span className="start-screen-rule-v" aria-hidden="true" />
        <span className="start-screen-title">BoothBait</span>
      </header>

      <div className="start-screen-column">
        <section className="start-screen-section start-screen-hero" aria-labelledby="start-title">
          <p className="start-screen-label">
            <span className="start-screen-warning" aria-hidden="true">⚠</span> device.kt — 1 critical problem
          </p>
          <h1 id="start-title" className="start-screen-headline">
            Can you defuse the bomb?
          </h1>
          <p className="start-screen-subline">Beat the clock on your phone · ~90s challenge · Win JetBrains swag</p>
          <p className="start-screen-timer" aria-label="90 second challenge">
            <span aria-hidden="true">
              01<span className="start-screen-timer-colon">:</span>30
            </span>
          </p>
        </section>

        <section className="start-screen-section" aria-labelledby="start-steps-title">
          <h2 id="start-steps-title" className="start-screen-label">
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

        <nav aria-label="Start" className="start-screen-section start-screen-actions">
          <Link to={PLAYER_PATHS.game} state={NEW_ROUND_STATE} className="start-screen-button">
            Start playing
          </Link>
        </nav>
      </div>
    </div>
  );
}
