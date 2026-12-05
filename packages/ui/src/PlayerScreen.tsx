import type { ReactNode } from 'react';
import { THEME } from './theme.js';

export const PLAYER_SCREEN_CSS = `
.cox-screen, .cox-screen *, .cox-screen *::before, .cox-screen *::after { box-sizing: border-box; }
.cox-screen { overflow-wrap: anywhere; }
.cox-screen :focus-visible { outline: 3px solid ${THEME.accent}; outline-offset: 2px; }
.cox-screen button, .cox-screen input, .cox-screen select { font: inherit; }
.cox-screen button:disabled { cursor: not-allowed; opacity: 0.55; }
.cox-screen a { color: ${THEME.accent}; }
`;

export interface PlayerScreenProps {
  readonly title?: ReactNode;
  readonly subtitle?: ReactNode;
  readonly children?: ReactNode;
}

export function PlayerScreen({ title, subtitle, children }: PlayerScreenProps) {
  return (
    <div
      className="cox-screen"
      style={{
        width: '100%',
        minHeight: '100dvh',
        background: THEME.background,
        color: THEME.text,
        fontFamily: THEME.fontSans,
        fontSize: 16,
        lineHeight: 1.5,
      }}
    >
      <style>{PLAYER_SCREEN_CSS}</style>
      <div
        style={{
          width: '100%',
          maxWidth: 480,
          margin: '0 auto',
          padding: '24px 16px 32px',
          display: 'flex',
          flexDirection: 'column',
          gap: 20,
        }}
      >
        {title ? (
          <header style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <h1 style={{ margin: 0, fontFamily: THEME.fontMono, fontSize: 24, lineHeight: 1.25 }}>{title}</h1>
            {subtitle ? <p style={{ margin: 0, color: THEME.textMuted }}>{subtitle}</p> : null}
          </header>
        ) : null}
        {children}
      </div>
    </div>
  );
}
