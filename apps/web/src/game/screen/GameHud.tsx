import { ActionButton, THEME } from '@codeorxplode/ui';
import { formatRemainingTime, type GameRoundView } from '../round/game-round.js';

export const LOW_TIME_MS = 30_000;

export interface GameHudProps {
  readonly view: GameRoundView;
  readonly muted: boolean;
  readonly onToggleMuted: () => void;
}

function StrikeMarks({ strikes, maxStrikes }: { readonly strikes: number; readonly maxStrikes: number }) {
  return (
    <span aria-hidden="true" style={{ letterSpacing: 2 }}>
      {Array.from({ length: maxStrikes }, (_, index) => (
        <span key={index} style={{ color: index < strikes ? THEME.danger : THEME.textMuted }}>{index < strikes ? '✕' : '○'}</span>
      ))}
    </span>
  );
}

export function GameHud({ view, muted, onToggleMuted }: GameHudProps) {
  const lowTime = view.status === 'playing' && view.remainingMs <= LOW_TIME_MS;
  const statStyle = { display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 } as const;
  const labelStyle = { fontSize: 12, color: THEME.textMuted, textTransform: 'uppercase', letterSpacing: 1 } as const;

  return (
    <header
      aria-label="Round status"
      style={{
        display: 'grid',
        gridTemplateColumns: '1fr 1fr 1fr auto',
        alignItems: 'center',
        gap: 12,
        padding: 12,
        borderRadius: 12,
        border: `1px solid ${THEME.border}`,
        background: THEME.surface,
        fontFamily: THEME.fontMono,
      }}
    >
      <div style={statStyle}>
        <span style={labelStyle}>Time</span>
        <time className="cox-hud-timer" data-low={lowTime} aria-label="Time remaining" style={{ fontSize: 22, fontWeight: 700 }}>
          {formatRemainingTime(view.remainingMs)}
        </time>
      </div>
      <div style={statStyle}>
        <span style={labelStyle}>Strikes</span>
        <span
          key={`strikes-${view.strikes}`}
          className="cox-hud-strikes"
          data-animate={view.strikes > 0}
          aria-label={`Strikes ${view.strikes} of ${view.maxStrikes}`}
          style={{ fontSize: 18 }}
        >
          <StrikeMarks strikes={view.strikes} maxStrikes={view.maxStrikes} />
        </span>
      </div>
      <div style={statStyle}>
        <span style={labelStyle}>Solved</span>
        <span
          key={`solved-${view.solvedCount}`}
          className="cox-hud-solved"
          data-animate={view.solvedCount > 0}
          aria-label={`Solved ${view.solvedCount} of ${view.totalCount}`}
          style={{ fontSize: 18 }}
        >
          {view.solvedCount}/{view.totalCount}
        </span>
      </div>
      <ActionButton variant="ghost" aria-pressed={muted} aria-label={muted ? 'Unmute sound' : 'Mute sound'} onClick={onToggleMuted}>
        <span aria-hidden="true">{muted ? '🔇' : '🔊'}</span>
      </ActionButton>
    </header>
  );
}
