import { io as connect, type Socket } from 'socket.io-client';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { createTempDir, readSolution, startServer, wrongAnswerFor, type RunningServer } from '../../test/helpers.js';

type Reply = Record<string, any>;

function emit(socket: Socket, event: string, payload?: unknown): Promise<Reply> {
  return socket.timeout(2_000).emitWithAck(event, payload) as Promise<Reply>;
}

function nextEvent(socket: Socket, event: string): Promise<Reply> {
  return new Promise((resolve) => socket.once(event, resolve));
}

describe('Socket.IO', () => {
  const temp = createTempDir('codeorxplode-sockets-');
  let running: RunningServer;
  const sockets: Socket[] = [];

  async function client(): Promise<Socket> {
    const socket = connect(running.baseUrl, { transports: ['websocket'], reconnection: false, forceNew: true });
    sockets.push(socket);
    await new Promise<void>((resolve, reject) => {
      socket.once('connect', resolve);
      socket.once('connect_error', reject);
    });
    return socket;
  }

  async function createSession(): Promise<{ sessionId: string; playerToken: string }> {
    const res = await fetch(`${running.baseUrl}/api/sessions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ nickname: 'Ana' }),
    });
    return (await res.json()) as { sessionId: string; playerToken: string };
  }

  beforeAll(async () => {
    running = await startServer(temp.dir);
  });

  afterEach(() => {
    for (const socket of sockets.splice(0)) socket.disconnect();
  });

  afterAll(async () => {
    await running.stop();
    temp.remove();
  });

  it('streams a player round to a spectator in real time', async () => {
    const created = await createSession();
    const player = await client();
    const spectator = await client();

    const joined = await emit(player, 'session:join', { sessionId: created.sessionId, token: created.playerToken });
    expect(joined).toMatchObject({ ok: true, session: { status: 'waiting' } });
    expect(await emit(spectator, 'spectator:join', { sessionId: created.sessionId })).toMatchObject({ ok: true });

    const spectatorStarted = nextEvent(spectator, 'game:started');
    expect(await emit(player, 'session:start', { sessionId: created.sessionId })).toMatchObject({
      ok: true,
      session: { status: 'playing' },
    });
    expect(await spectatorStarted).toEqual({ sessionId: created.sessionId });

    const solution = readSolution(running.server.db, created.sessionId);
    const spectatorStrike = nextEvent(spectator, 'game:strike');
    await emit(player, 'module:action', {
      sessionId: created.sessionId,
      actionId: 'a1',
      moduleId: 'test-module',
      revision: 0,
      payload: wrongAnswerFor(solution),
    });
    expect(await spectatorStrike).toEqual({ sessionId: created.sessionId, strikes: 1 });

    const spectatorSolved = nextEvent(spectator, 'module:solved');
    const spectatorFinished = nextEvent(spectator, 'game:finished');
    const playerSnapshot = nextEvent(player, 'game:snapshot');
    const outcome = await emit(player, 'module:action', {
      sessionId: created.sessionId,
      actionId: 'a2',
      moduleId: 'test-module',
      revision: 1,
      payload: solution,
    });

    expect(outcome).toMatchObject({ ok: true, accepted: true, session: { status: 'solved' } });
    expect(await spectatorSolved).toEqual({ sessionId: created.sessionId, moduleId: 'test-module' });
    expect(await spectatorFinished).toMatchObject({ sessionId: created.sessionId, status: 'solved', reason: 'completed' });
    expect((await playerSnapshot).session.status).toBe('solved');
  });

  it('lists active sessions for the booth spectator and pushes new rounds', async () => {
    const spectator = await client();
    const list = await emit(spectator, 'spectator:join');
    expect(list).toMatchObject({ ok: true });
    expect(Array.isArray(list.sessions)).toBe(true);

    const created = await createSession();
    const player = await client();
    await emit(player, 'session:join', { sessionId: created.sessionId, token: created.playerToken });
    const started = nextEvent(spectator, 'game:started');
    await emit(player, 'session:start', { sessionId: created.sessionId });

    expect(await started).toEqual({ sessionId: created.sessionId });
  });

  it('rejects unauthorized joins and actions', async () => {
    const created = await createSession();
    const intruder = await client();

    expect(await emit(intruder, 'session:join', { sessionId: created.sessionId, token: 'wrong' })).toMatchObject({
      ok: false,
      error: 'UNAUTHORIZED',
    });
    expect(
      await emit(intruder, 'module:action', {
        sessionId: created.sessionId,
        actionId: 'x',
        moduleId: 'test-module',
        revision: 0,
        payload: 1,
      }),
    ).toMatchObject({ ok: false, error: 'UNAUTHORIZED' });
    expect(await emit(intruder, 'session:start', { sessionId: created.sessionId })).toMatchObject({ ok: false });
    expect(await emit(intruder, 'spectator:join', { sessionId: 'missing' })).toMatchObject({ ok: false, error: 'NOT_FOUND' });
  });

  it('sends the current snapshot again on reconnect', async () => {
    const created = await createSession();
    const first = await client();
    await emit(first, 'session:join', { sessionId: created.sessionId, token: created.playerToken });
    await emit(first, 'session:start', { sessionId: created.sessionId });
    first.disconnect();

    const second = await client();
    const rejoined = await emit(second, 'session:join', { sessionId: created.sessionId, token: created.playerToken });

    expect(rejoined).toMatchObject({ ok: true, session: { status: 'playing' } });
    expect(rejoined.session.deadlineAtMs).toBeGreaterThan(Date.now());
  });

  it('disconnects a client that sends an oversized message', async () => {
    const socket = await client();
    const disconnected = nextEvent(socket, 'disconnect');

    socket.emit('module:action', { payload: 'x'.repeat(32 * 1024) });

    expect(await disconnected).toBeDefined();
  });
});
