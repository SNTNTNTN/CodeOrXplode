import { PlayerScreen, THEME } from '@codeorxplode/ui';
import { Link } from 'react-router';
import { PLAYER_PATHS } from './player-paths.js';

const STEPS = ['Pick a nickname', 'Choose Solo or Duo', 'Get ready and defuse'] as const;

const linkButtonStyle = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  minHeight: 44,
  minWidth: 44,
  padding: '10px 16px',
  borderRadius: 8,
  fontWeight: 600,
  textDecoration: 'none',
} as const;

export function StartScreen() {
  return (
    <PlayerScreen>
      <section
        aria-labelledby="start-title"
        style={{ display: 'flex', flexDirection: 'column', gap: 16, padding: 16, borderRadius: 12, background: THEME.surface, border: `1px solid ${THEME.border}` }}
      >
        <p style={{ margin: 0, fontFamily: THEME.fontMono, color: THEME.textMuted, fontSize: 14 }}>
          <span style={{ color: THEME.warning }}>⚠</span> device.kt — 1 critical problem
        </p>
        <h1 id="start-title" style={{ margin: 0, fontFamily: THEME.fontMono, fontSize: 32, lineHeight: 1.15 }}>
          Code<span style={{ color: THEME.danger }}>Or</span>Xplode
        </h1>
        <p style={{ margin: 0, color: THEME.textMuted }}>
          Stabilize the device before the timer runs out. Play alone or with a partner reading the manual.
        </p>
        <ol style={{ margin: 0, paddingLeft: 24, display: 'grid', gap: 4, fontFamily: THEME.fontMono, fontSize: 15 }}>
          {STEPS.map((step) => <li key={step}>{step}</li>)}
        </ol>
      </section>
      <nav aria-label="Start" style={{ display: 'grid', gap: 12 }}>
        <Link to={PLAYER_PATHS.setup} style={{ ...linkButtonStyle, background: THEME.accent, color: THEME.accentText }}>
          Start playing
        </Link>
        <Link to={PLAYER_PATHS.join} style={{ ...linkButtonStyle, border: `1px solid ${THEME.border}`, color: THEME.text }}>
          I have a join code
        </Link>
      </nav>
    </PlayerScreen>
  );
}
