import { describe, expect, it } from 'vitest';
import { getLobbyReadiness } from './lobby-state.js';
import { buildJoinPath, buildLobbyPath, LOBBY_PARTICIPANT_PARAM } from './player-paths.js';
import { createSetupForm, EMPTY_SETUP_FORM, getSubmitLabel, submitSetupRequest, validateSetupForm, type SetupForm } from './player-setup.js';
import { createMockSessionAdapter } from './session/mock-session-adapter.js';
import type { SessionAdapter } from './session/session-adapter.js';

function parseLobbyPath(path: string) {
  const url = new URL(path, 'http://localhost');
  const match = /^\/lobby\/([^/]+)$/.exec(url.pathname);
  return { sessionId: match ? decodeURIComponent(match[1]!) : null, participantId: url.searchParams.get(LOBBY_PARTICIPANT_PARAM) };
}

async function walkToLobby(adapter: SessionAdapter, form: SetupForm) {
  const validation = validateSetupForm(form);
  if (!validation.ok) {
    throw new Error(JSON.stringify(validation.errors));
  }
  const path = await submitSetupRequest(adapter, validation.request);
  const { sessionId, participantId } = parseLobbyPath(path);
  return { path, participantId, session: await adapter.getSession(sessionId!) };
}

describe('setup form', () => {
  it('starts in Solo, and a join link preselects Duo join with the code', () => {
    expect(createSetupForm()).toEqual(EMPTY_SETUP_FORM);
    expect(createSetupForm('ab3x7k')).toEqual({ nickname: '', mode: 'duo', duoAction: 'join', joinCode: 'ab3x7k' });
    expect(createSetupForm('')).toMatchObject({ mode: 'duo', duoAction: 'join', joinCode: '' });
  });

  it('reports nickname and join code errors together', () => {
    expect(validateSetupForm({ nickname: '', mode: 'duo', duoAction: 'join', joinCode: '12' })).toEqual({
      ok: false,
      errors: { nickname: expect.stringContaining('nickname'), joinCode: expect.stringContaining('6 characters') },
    });
  });

  it('ignores the join code outside Duo join', () => {
    for (const form of [
      { nickname: 'Ana', mode: 'solo', duoAction: 'join', joinCode: '??' },
      { nickname: 'Ana', mode: 'duo', duoAction: 'create', joinCode: '??' },
    ] as const) {
      expect(validateSetupForm(form)).toEqual({ ok: true, request: { kind: 'create', nickname: 'Ana', mode: form.mode } });
    }
  });

  it('normalizes values in the request', () => {
    expect(validateSetupForm({ nickname: '  Ana  B ', mode: 'duo', duoAction: 'join', joinCode: 'ab3-x7k' })).toEqual({
      ok: true,
      request: { kind: 'join', nickname: 'Ana B', joinCode: 'AB3X7K' },
    });
  });

  it('labels the submit button for each path', () => {
    expect(getSubmitLabel({ ...EMPTY_SETUP_FORM, mode: 'solo' })).toBe('Continue to round setup');
    expect(getSubmitLabel({ ...EMPTY_SETUP_FORM, mode: 'duo', duoAction: 'create' })).toBe('Create Duo session');
    expect(getSubmitLabel({ ...EMPTY_SETUP_FORM, mode: 'duo', duoAction: 'join' })).toBe('Join Duo session');
  });
});

describe('navigation from setup to round preparation', () => {
  it('walks the Solo flow to a lobby with one Solo player', async () => {
    const adapter = createMockSessionAdapter({ partnerJoinDelayMs: null });
    const { path, participantId, session } = await walkToLobby(adapter, { ...EMPTY_SETUP_FORM, nickname: 'Ana' });

    expect(path).toMatch(/^\/lobby\/mock-session-\d+\?participant=mock-participant-\d+$/);
    expect(session).toMatchObject({ mode: 'solo', joinCode: null, status: 'waiting' });
    expect(session.participants).toEqual([{ participantId, nickname: 'Ana', role: 'solo', ready: false }]);
    expect(getLobbyReadiness(session, participantId)).toMatchObject({ missingRoles: [], allReady: false, canStart: false, isStarter: true });
  });

  it('walks the Duo create flow to a lobby that shows a join code', async () => {
    const adapter = createMockSessionAdapter({ partnerJoinDelayMs: null });
    const { participantId, session } = await walkToLobby(adapter, { ...EMPTY_SETUP_FORM, nickname: 'Defuser Ana', mode: 'duo' });

    expect(session.mode).toBe('duo');
    expect(session.joinCode).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
    expect(session.participants).toEqual([{ participantId, nickname: 'Defuser Ana', role: 'defuser', ready: false }]);
    expect(getLobbyReadiness(session, participantId).missingRoles).toEqual(['expert']);
  });

  it('lets an Expert join the created session with the manually typed code', async () => {
    const adapter = createMockSessionAdapter({ partnerJoinDelayMs: null, unknownJoinCode: 'reject' });
    const host = await walkToLobby(adapter, { ...EMPTY_SETUP_FORM, nickname: 'Ana', mode: 'duo' });
    const typedCode = `${host.session.joinCode!.slice(0, 3).toLowerCase()} ${host.session.joinCode!.slice(3)}`;
    const expert = await walkToLobby(adapter, { nickname: 'Bo', mode: 'duo', duoAction: 'join', joinCode: typedCode });

    expect(expert.session.sessionId).toBe(host.session.sessionId);
    expect(expert.session.participants.map((participant) => participant.role)).toEqual(['defuser', 'expert']);
    expect(getLobbyReadiness(expert.session, expert.participantId)).toMatchObject({ missingRoles: [], isStarter: false });
  });

  it('builds join and lobby paths that survive unusual identifiers', () => {
    expect(buildJoinPath('AB3X7K')).toBe('/join/AB3X7K');
    expect(parseLobbyPath(buildLobbyPath('a/b c', 'p&1'))).toEqual({ sessionId: 'a/b c', participantId: 'p&1' });
  });
});
