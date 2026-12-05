import { THEME } from '@codeorxplode/ui';
import { Link } from 'react-router';
import { PLAYER_PATHS } from '../player-paths.js';
import { formatRemainingTime, type GameRoundView } from '../round/game-round.js';

const FAILURE_MESSAGES: Readonly<Record<'expired' | 'max-strikes', string>> = {
  expired: 'The timer ran out.',
  'max-strikes': 'Too many strikes.',
};

export interface RoundResultProps {
  readonly view: GameRoundView;
}

export function RoundResult({ view }: RoundResultProps) {
  const solved = view.status === 'solved';
  const failureMessage = view.reason === 'expired' || view.reason === 'max-strikes' ? FAILURE_MESSAGES[view.reason] : null;

  return (
    <section
      className="cox-round-result"
      role="alert"
      aria-label="Round result"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
        padding: 16,
        borderRadius: 12,
        border: `1px solid ${solved ? THEME.success : THEME.danger}`,
        background: THEME.surface,
      }}
    >
      <h2 style={{ margin: 0, fontFamily: THEME.fontMono, color: solved ? THEME.success : THEME.danger }}>
        {solved ? 'Device defused' : 'Device exploded'}
      </h2>
      {failureMessage ? <p style={{ margin: 0 }}>{failureMessage}</p> : null}
      <p style={{ margin: 0, fontFamily: THEME.fontMono }}>
        Solved {view.solvedCount}/{view.totalCount} · Strikes {view.strikes}
        {solved && view.scoreMs !== null ? ` · Score ${formatRemainingTime(view.scoreMs)}` : ''}
      </p>
      <Link to={PLAYER_PATHS.setup} style={{ display: 'inline-flex', alignItems: 'center', minHeight: 44, fontWeight: 600 }}>
        Play again
      </Link>
    </section>
  );
}
