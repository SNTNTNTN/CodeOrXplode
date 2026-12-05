import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { getLobbyReadiness } from './lobby-state.js';
import { getStartHint, LobbyView } from './LobbyView.js';
import type { PlayerSession } from './session/session-types.js';

const noop = () => undefined;

const duoWaiting: PlayerSession = {
  sessionId: 's1',
  mode: 'duo',
  joinCode: 'AB3X7K',
  status: 'waiting',
  participants: [{ participantId: 'p1', nickname: 'Ana', role: 'defuser', ready: true }],
};

const duoFull: PlayerSession = {
  ...duoWaiting,
  participants: [...duoWaiting.participants, { participantId: 'p2', nickname: 'Bo', role: 'expert', ready: false }],
};

const duoReady: PlayerSession = {
  ...duoFull,
  participants: duoFull.participants.map((participant) => ({ ...participant, ready: true })),
};

function renderLobby(session: PlayerSession, participantId: string | null) {
  return renderToStaticMarkup(<LobbyView session={session} participantId={participantId} onToggleReady={noop} onStart={noop} />);
}

describe('lobby readiness', () => {
  it('derives missing roles, waiting players and who can start', () => {
    expect(getLobbyReadiness(duoWaiting, 'p1')).toMatchObject({ missingRoles: ['expert'], allReady: false, canStart: false, isStarter: true });
    expect(getLobbyReadiness(duoFull, 'p1').waitingFor.map((participant) => participant.nickname)).toEqual(['Bo']);
    expect(getLobbyReadiness(duoReady, 'p1')).toMatchObject({ allReady: true, canStart: true });
    expect(getLobbyReadiness(duoReady, 'p2')).toMatchObject({ allReady: true, canStart: false, isStarter: false });
    expect(getLobbyReadiness({ ...duoReady, status: 'started' }, 'p1').canStart).toBe(false);
  });

  it('explains what the lobby is waiting for', () => {
    expect(getStartHint(duoWaiting, 'p1')).toBe('Waiting for the Expert to join.');
    expect(getStartHint(duoFull, 'p1')).toBe('Waiting for Bo to get ready.');
    expect(getStartHint(duoReady, 'p1')).toBe('Everyone is ready. Start when you are.');
    expect(getStartHint(duoReady, 'p2')).toBe('Everyone is ready. The Defuser starts the round.');
  });
});

describe('LobbyView', () => {
  it('shows nickname, mode, role and the join code while the Expert is missing', () => {
    const markup = renderLobby(duoWaiting, 'p1');

    expect(markup).toContain('Ana');
    expect(markup).toContain('Duo');
    expect(markup).toContain('Defuser');
    expect(markup).toContain('data-testid="join-code"');
    expect(markup).toContain('AB3X7K');
    expect(markup).toContain('/join/AB3X7K');
    expect(markup).toMatch(/<button[^>]*disabled=""[^>]*>Start round<\/button>/);
  });

  it('keeps the join code visible after the Expert joined and enables start when everyone is ready', () => {
    const markup = renderLobby(duoReady, 'p1');

    expect(markup).toContain('data-testid="join-code"');
    expect(markup).toContain('The Expert has joined with this code.');
    expect(markup).not.toContain('/join/AB3X7K');
    expect(markup).toMatch(/<button(?![^>]*disabled)[^>]*>Start round<\/button>/);
    expect(markup).toContain('aria-pressed="true"');
  });

  it('hides the join code once the round started', () => {
    expect(renderLobby({ ...duoReady, status: 'started' }, 'p1')).not.toContain('data-testid="join-code"');
  });

  it('does not offer the start button to the Expert', () => {
    const markup = renderLobby(duoReady, 'p2');

    expect(markup).toContain('Expert');
    expect(markup).not.toContain('Start round');
    expect(markup).toContain('Not ready');
  });

  it('shows a Solo lobby without join code or roles', () => {
    const markup = renderLobby({ sessionId: 's2', mode: 'solo', joinCode: null, status: 'waiting', participants: [{ participantId: 'p1', nickname: 'Ana', role: 'solo', ready: false }] }, 'p1');

    expect(markup).toContain('Solo');
    expect(markup).not.toContain('join-code');
    expect(markup).not.toContain('Defuser');
    expect(markup).toContain('I’m ready');
  });
});
