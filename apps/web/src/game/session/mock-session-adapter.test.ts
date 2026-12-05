import { afterEach, describe, expect, it, vi } from 'vitest';
import { createMockSessionAdapter, DEFAULT_PARTNER_JOIN_DELAY_MS, MOCK_PARTNER_NICKNAMES } from './mock-session-adapter.js';
import { SessionAdapterError, type PlayerSession } from './session-types.js';

function sequenceRandom(values: readonly number[]) {
  let index = 0;
  return () => values[index++ % values.length]!;
}

async function expectSessionError(promise: Promise<unknown>, code: SessionAdapterError['code']) {
  await expect(promise).rejects.toBeInstanceOf(SessionAdapterError);
  await expect(promise).rejects.toMatchObject({ code });
}

afterEach(() => {
  vi.useRealTimers();
});

describe('mock session adapter', () => {
  it('identifies itself as a mock', () => {
    expect(createMockSessionAdapter().kind).toBe('mock');
  });

  it('generates distinct join codes from the injected random source', async () => {
    const adapter = createMockSessionAdapter({ partnerJoinDelayMs: null, random: sequenceRandom([0, 0, 0, 0, 0, 0, 0.99, 0.99, 0.99, 0.99, 0.99, 0.99]) });
    const first = await adapter.createSession({ nickname: 'Ana', mode: 'duo' });
    const second = await adapter.createSession({ nickname: 'Bo', mode: 'duo' });

    expect(first.session.joinCode).toBe('AAAAAA');
    expect(second.session.joinCode).toBe('999999');
  });

  it('fails instead of looping when no unique join code can be generated', async () => {
    const adapter = createMockSessionAdapter({ partnerJoinDelayMs: null, random: () => 0 });
    await adapter.createSession({ nickname: 'Ana', mode: 'duo' });
    await expect(adapter.createSession({ nickname: 'Bo', mode: 'duo' })).rejects.toThrow('unique join code');
  });

  it('toggles readiness and lets the Solo player start only when ready', async () => {
    const adapter = createMockSessionAdapter();
    const { session, participantId } = await adapter.createSession({ nickname: 'Ana', mode: 'solo' });

    await expectSessionError(adapter.startRound(session.sessionId, participantId), 'NOT_READY');
    const ready = await adapter.setReady(session.sessionId, participantId, true);
    expect(ready.participants[0]!.ready).toBe(true);
    expect((await adapter.startRound(session.sessionId, participantId)).status).toBe('started');
  });

  it('allows only the Defuser to start a Duo round', async () => {
    const adapter = createMockSessionAdapter({ partnerJoinDelayMs: null, unknownJoinCode: 'reject' });
    const host = await adapter.createSession({ nickname: 'Ana', mode: 'duo' });
    const expert = await adapter.joinSession({ nickname: 'Bo', joinCode: host.session.joinCode! });
    await adapter.setReady(host.session.sessionId, host.participantId, true);
    await adapter.setReady(host.session.sessionId, expert.participantId, true);

    await expectSessionError(adapter.startRound(host.session.sessionId, expert.participantId), 'NOT_ALLOWED');
    expect((await adapter.startRound(host.session.sessionId, host.participantId)).status).toBe('started');
  });

  it('rejects unknown sessions, unknown participants, a second Expert and unknown codes when configured', async () => {
    const adapter = createMockSessionAdapter({ partnerJoinDelayMs: null, unknownJoinCode: 'reject' });
    const host = await adapter.createSession({ nickname: 'Ana', mode: 'duo' });
    await adapter.joinSession({ nickname: 'Bo', joinCode: host.session.joinCode! });

    await expectSessionError(adapter.getSession('missing'), 'SESSION_NOT_FOUND');
    await expectSessionError(adapter.setReady(host.session.sessionId, 'nobody', true), 'PARTICIPANT_NOT_FOUND');
    await expectSessionError(adapter.joinSession({ nickname: 'Cy', joinCode: host.session.joinCode! }), 'SESSION_FULL');
    await expectSessionError(adapter.joinSession({ nickname: 'Cy', joinCode: 'ZZZZZZ' }), 'SESSION_NOT_FOUND');
  });

  it('hosts an unknown join code with a ready mock Defuser by default so one device can walk the Expert flow', async () => {
    const adapter = createMockSessionAdapter({ partnerJoinDelayMs: null });
    const { session, participantId } = await adapter.joinSession({ nickname: 'Bo', joinCode: 'ZZZZZZ' });

    expect(session).toMatchObject({ mode: 'duo', joinCode: 'ZZZZZZ', status: 'waiting' });
    expect(session.participants).toEqual([
      expect.objectContaining({ nickname: MOCK_PARTNER_NICKNAMES.defuser, role: 'defuser', ready: true }),
      { participantId, nickname: 'Bo', role: 'expert', ready: false },
    ]);
  });

  it('adds a ready mock Expert after the configured delay and notifies subscribers', async () => {
    vi.useFakeTimers();
    const adapter = createMockSessionAdapter({ partnerJoinDelayMs: 1000 });
    const { session } = await adapter.createSession({ nickname: 'Ana', mode: 'duo' });
    const updates: PlayerSession[] = [];
    const unsubscribe = adapter.subscribe(session.sessionId, (update) => updates.push(update));

    vi.advanceTimersByTime(999);
    expect(updates).toHaveLength(0);
    vi.advanceTimersByTime(1);
    expect(updates).toHaveLength(1);
    expect(updates[0]!.participants[1]).toMatchObject({ nickname: MOCK_PARTNER_NICKNAMES.expert, role: 'expert', ready: true });

    unsubscribe();
    await adapter.setReady(session.sessionId, session.participants[0]!.participantId, true);
    expect(updates).toHaveLength(1);
  });

  it('waits long enough by default for the Defuser to read the join code', async () => {
    vi.useFakeTimers();
    const adapter = createMockSessionAdapter();
    const { session } = await adapter.createSession({ nickname: 'Ana', mode: 'duo' });

    vi.advanceTimersByTime(DEFAULT_PARTNER_JOIN_DELAY_MS - 1);
    expect((await adapter.getSession(session.sessionId)).participants).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect((await adapter.getSession(session.sessionId)).participants).toHaveLength(2);
  });

  it('does not add a mock Expert when a real one already joined', async () => {
    vi.useFakeTimers();
    const adapter = createMockSessionAdapter({ partnerJoinDelayMs: 1000 });
    const host = await adapter.createSession({ nickname: 'Ana', mode: 'duo' });
    await adapter.joinSession({ nickname: 'Bo', joinCode: host.session.joinCode! });

    vi.advanceTimersByTime(1000);
    const session = await adapter.getSession(host.session.sessionId);
    expect(session.participants.map((participant) => participant.nickname)).toEqual(['Ana', 'Bo']);
  });

  it('returns new session objects instead of mutating earlier snapshots', async () => {
    const adapter = createMockSessionAdapter();
    const { session, participantId } = await adapter.createSession({ nickname: 'Ana', mode: 'solo' });
    const updated = await adapter.setReady(session.sessionId, participantId, true);

    expect(updated).not.toBe(session);
    expect(session.participants[0]!.ready).toBe(false);
  });
});
