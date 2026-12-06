import { TimerText } from '../PlayerShell.js';
import { formatRemainingTime, type GameRoundView } from '../round/game-round.js';

export const LOW_TIME_MS = 30_000;

export interface GameHudProps {
  readonly view: GameRoundView;
}

export interface MuteButtonProps {
  readonly muted: boolean;
  readonly onToggleMuted: () => void;
}

function SoundIcon({ muted }: { readonly muted: boolean }) {
  return (
    <svg
      aria-hidden="true"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M11 5 6 9H2v6h4l5 4V5Z" />
      {muted ? (
        <path d="m16 9 6 6m0-6-6 6" />
      ) : (
        <path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" />
      )}
    </svg>
  );
}

export function MuteButton({ muted, onToggleMuted }: MuteButtonProps) {
  return (
    <button
      type="button"
      className="player-icon-button"
      aria-pressed={muted}
      aria-label={muted ? 'Unmute sound' : 'Mute sound'}
      onClick={onToggleMuted}
    >
      <SoundIcon muted={muted} />
    </button>
  );
}

function StrikeMarks({ strikes, maxStrikes }: { readonly strikes: number; readonly maxStrikes: number }) {
  return (
    <span aria-hidden="true">
      {Array.from({ length: maxStrikes }, (_, index) => (
        <span key={index} className="game-hud-strike" data-hit={index < strikes}>{index < strikes ? '✕' : '○'}</span>
      ))}
    </span>
  );
}

export function GameHud({ view }: GameHudProps) {
  const lowTime = view.status === 'playing' && view.remainingMs <= LOW_TIME_MS;
  const remaining = formatRemainingTime(view.remainingMs);

  return (
    <header aria-label="Round status" className="player-section game-hud">
      <div className="game-hud-timer-block">
        <span className="player-label">Time remaining</span>
        <time className="player-timer game-hud-timer" data-low={lowTime} aria-label={`Time remaining ${remaining}`}>
          <TimerText text={remaining} />
        </time>
      </div>
      <div className="game-hud-stats">
        <div className="game-hud-stat">
          <span className="player-label">Strikes</span>
          <span
            key={`strikes-${view.strikes}`}
            className="game-hud-stat-value game-hud-strikes"
            data-animate={view.strikes > 0}
            aria-label={`Strikes ${view.strikes} of ${view.maxStrikes}`}
          >
            <StrikeMarks strikes={view.strikes} maxStrikes={view.maxStrikes} />
          </span>
        </div>
        <span className="game-hud-stats-rule" aria-hidden="true" />
        <div className="game-hud-stat">
          <span className="player-label">Solved</span>
          <span
            key={`solved-${view.solvedCount}`}
            className="game-hud-stat-value game-hud-solved"
            data-animate={view.solvedCount > 0}
            data-complete={view.totalCount > 0 && view.solvedCount === view.totalCount}
            aria-label={`Solved ${view.solvedCount} of ${view.totalCount}`}
          >
            {view.solvedCount}/{view.totalCount}
          </span>
        </div>
      </div>
    </header>
  );
}
