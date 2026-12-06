import { ActionButton, THEME } from '@codeorxplode/ui';
import { findParticipant, getLobbyReadiness } from './lobby-state.js';
import { buildJoinPath } from './player-paths.js';
import type { PlayerRole, PlayerSession } from './session/session-types.js';

export const ROLE_LABELS: Readonly<Record<PlayerRole, string>> = { solo: 'Solo', defuser: 'Defuser', expert: 'Expert' };
const MODE_LABELS = { solo: 'Solo', duo: 'Duo' } as const;

export interface LobbyViewProps {
  readonly eventId?: string;
  readonly session: PlayerSession;
  readonly participantId: string | null;
  readonly busy?: boolean;
  readonly error?: string | null;
  readonly onToggleReady: () => void;
  readonly onStart: () => void;
}

const cardStyle = { padding: 16, borderRadius: 12, background: THEME.surface, border: `1px solid ${THEME.border}`, minWidth: 0 } as const;

export function getStartHint(session: PlayerSession, participantId: string | null): string {
  const readiness = getLobbyReadiness(session, participantId);
  if (session.status === 'started') {
    return 'The round has started.';
  }
  if (readiness.missingRoles.length > 0) {
    return `Waiting for the ${readiness.missingRoles.map((role) => ROLE_LABELS[role]).join(' and ')} to join.`;
  }
  if (!readiness.allReady) {
    return `Waiting for ${readiness.waitingFor.map((participant) => participant.nickname).join(', ')} to get ready.`;
  }
  return readiness.isStarter ? 'Everyone is ready. Start when you are.' : 'Everyone is ready. The Defuser starts the round.';
}

export function LobbyView({ eventId, session, participantId, busy = false, error = null, onToggleReady, onStart }: LobbyViewProps) {
  const viewer = findParticipant(session, participantId);
  const readiness = getLobbyReadiness(session, participantId);
  const showJoinCode = session.mode === 'duo' && session.joinCode !== null && session.status === 'waiting';
  const expertMissing = readiness.missingRoles.includes('expert');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <dl style={{ ...cardStyle, margin: 0, display: 'grid', gridTemplateColumns: 'auto minmax(0, 1fr)', gap: '8px 16px' }}>
        <dt style={{ color: THEME.textMuted }}>Nickname</dt>
        <dd style={{ margin: 0, fontWeight: 600 }}>{viewer?.nickname ?? 'Spectating'}</dd>
        <dt style={{ color: THEME.textMuted }}>Mode</dt>
        <dd style={{ margin: 0, fontWeight: 600 }}>{MODE_LABELS[session.mode]}</dd>
        {viewer && session.mode === 'duo' ? (
          <>
            <dt style={{ color: THEME.textMuted }}>Role</dt>
            <dd style={{ margin: 0, fontWeight: 600 }}>{ROLE_LABELS[viewer.role]}</dd>
          </>
        ) : null}
      </dl>

      {showJoinCode ? (
        <section aria-labelledby="join-code-title" style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <h2 id="join-code-title" style={{ margin: 0, fontSize: 16 }}>Expert join code</h2>
          <p
            data-testid="join-code"
            style={{ margin: 0, fontFamily: THEME.fontMono, fontSize: 36, fontWeight: 700, letterSpacing: '0.2em', color: THEME.accent }}
          >
            {session.joinCode}
          </p>
          <p style={{ margin: 0, color: THEME.textMuted, fontSize: 14 }}>
            {expertMissing ? (
              <>Your partner opens <span style={{ fontFamily: THEME.fontMono }}>{buildJoinPath(session.joinCode!, eventId)}</span> or enters the code under “I have a join code”.</>
            ) : 'The Expert has joined with this code.'}
          </p>
        </section>
      ) : null}

      <section aria-labelledby="players-title" style={{ ...cardStyle, display: 'flex', flexDirection: 'column', gap: 8 }}>
        <h2 id="players-title" style={{ margin: 0, fontSize: 16 }}>Players</h2>
        <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'grid', gap: 8 }}>
          {session.participants.map((participant) => (
            <li key={participant.participantId} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
              <span>
                {participant.nickname}
                {session.mode === 'duo' ? <span style={{ color: THEME.textMuted }}> · {ROLE_LABELS[participant.role]}</span> : null}
              </span>
              <span style={{ fontFamily: THEME.fontMono, color: participant.ready ? THEME.success : THEME.warning }}>
                {participant.ready ? '● ready' : '○ not ready'}
              </span>
            </li>
          ))}
          {readiness.missingRoles.map((role) => (
            <li key={role} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', color: THEME.textMuted }}>
              <span>{ROLE_LABELS[role]}</span>
              <span style={{ fontFamily: THEME.fontMono }}>… waiting</span>
            </li>
          ))}
        </ul>
      </section>

      <p role="status" style={{ margin: 0 }}>{getStartHint(session, participantId)}</p>
      {error ? <p role="alert" style={{ margin: 0, color: THEME.danger }}>{error}</p> : null}

      {viewer && session.status === 'waiting' ? (
        <div style={{ display: 'grid', gap: 12 }}>
          <ActionButton variant={viewer.ready ? 'secondary' : 'primary'} fullWidth disabled={busy} aria-pressed={viewer.ready} onClick={onToggleReady}>
            {viewer.ready ? 'Not ready' : 'I’m ready'}
          </ActionButton>
          {readiness.isStarter ? (
            <ActionButton fullWidth disabled={busy || !readiness.canStart} onClick={onStart}>
              Start round
            </ActionButton>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
