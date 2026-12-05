import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTempDir, readSolution, startServer, wrongAnswerFor, type RunningServer } from '../../test/helpers.js';

interface CreatedSessionBody {
  sessionId: string;
  playerToken: string;
  session: { status: string; revision: number; deadlineAtMs: number | null };
}

describe('REST API', () => {
  const temp = createTempDir('codeorxplode-api-');
  let running: RunningServer;

  async function request(method: string, path: string, options: { token?: string; body?: unknown; raw?: string } = {}) {
    const headers: Record<string, string> = { 'content-type': 'application/json' };
    if (options.token) headers.authorization = `Bearer ${options.token}`;
    const res = await fetch(`${running.baseUrl}${path}`, {
      method,
      headers,
      body: options.raw ?? (options.body === undefined ? undefined : JSON.stringify(options.body)),
    });
    return { status: res.status, body: (await res.json()) as Record<string, any> };
  }

  async function createSession(): Promise<CreatedSessionBody> {
    const { status, body } = await request('POST', '/api/sessions', { body: { nickname: 'Ana', participantId: 'p-1' } });
    expect(status).toBe(201);
    return body as CreatedSessionBody;
  }

  async function startedSession(): Promise<CreatedSessionBody> {
    const created = await createSession();
    await request('POST', `/api/sessions/${created.sessionId}/start`, { token: created.playerToken });
    return created;
  }

  beforeAll(async () => {
    running = await startServer(temp.dir, { admin: { password: 'booth-pass', maxFailedLogins: 2 } });
  });

  afterAll(async () => {
    await running.stop();
    temp.remove();
  });

  it('creates, starts and solves a session over HTTP', async () => {
    const created = await createSession();
    expect(created.session.status).toBe('waiting');

    const started = await request('POST', `/api/sessions/${created.sessionId}/start`, { token: created.playerToken });
    expect(started.status).toBe(200);
    expect(started.body.session.status).toBe('playing');
    expect(started.body.events).toEqual([{ type: 'game:started' }]);

    const solved = await request('POST', `/api/sessions/${created.sessionId}/actions`, {
      token: created.playerToken,
      body: {
        actionId: 'a1',
        moduleId: 'test-module',
        revision: 0,
        payload: readSolution(running.server.db, created.sessionId),
      },
    });
    expect(solved.status).toBe(200);
    expect(solved.body).toMatchObject({ accepted: true, session: { status: 'solved', revision: 1 } });
  });

  it('returns 401 for a missing or wrong player token', async () => {
    const created = await startedSession();
    const action = { actionId: 'a1', moduleId: 'test-module', revision: 0, payload: 1 };

    expect((await request('POST', `/api/sessions/${created.sessionId}/actions`, { body: action })).status).toBe(401);
    expect(
      (await request('POST', `/api/sessions/${created.sessionId}/actions`, { token: 'nope', body: action })).status,
    ).toBe(401);
    expect((await request('GET', `/api/sessions/${created.sessionId}`)).status).toBe(401);
    expect(
      (await request('POST', `/api/sessions/${created.sessionId}/start`, { token: (await createSession()).playerToken }))
        .status,
    ).toBe(401);
  });

  it('answers a duplicate action without changing state', async () => {
    const created = await startedSession();
    const action = {
      actionId: 'dup-1',
      moduleId: 'test-module',
      revision: 0,
      payload: wrongAnswerFor(readSolution(running.server.db, created.sessionId)),
    };

    const first = await request('POST', `/api/sessions/${created.sessionId}/actions`, { token: created.playerToken, body: action });
    const second = await request('POST', `/api/sessions/${created.sessionId}/actions`, { token: created.playerToken, body: action });

    expect(first.body).toMatchObject({ accepted: true, session: { strikes: 1, revision: 1 } });
    expect(second.body).toMatchObject({ accepted: false, rejectionReason: 'DUPLICATE_ACTION', session: { strikes: 1, revision: 1 } });
  });

  it('validates input and payload size', async () => {
    expect((await request('POST', '/api/sessions', { body: { nickname: '' } })).body).toMatchObject({
      error: 'INVALID_INPUT',
    });
    expect((await request('POST', '/api/sessions', { raw: '{not json' })).status).toBe(400);
    expect(
      (await request('POST', '/api/sessions', { body: { nickname: 'Ana', padding: 'x'.repeat(20_000) } })).status,
    ).toBe(413);
    expect((await request('GET', '/api/sessions/missing', { token: 'x' })).status).toBe(404);
    expect((await request('GET', '/api/unknown')).body).toEqual({ error: 'NOT_FOUND' });
  });

  it('serves read-only spectator views without private state', async () => {
    const created = await startedSession();

    const list = await request('GET', '/api/spectator/sessions');
    const single = await request('GET', `/api/spectator/sessions/${created.sessionId}`);

    expect(list.body.sessions.map((session: { sessionId: string }) => session.sessionId)).toContain(created.sessionId);
    expect(single.body.session).toMatchObject({ sessionId: created.sessionId, status: 'playing' });
    expect(JSON.stringify([list.body, single.body])).not.toMatch(/solution|seed|playerToken|participant/i);
    expect((await request('POST', `/api/spectator/sessions/${created.sessionId}`)).status).toBe(404);
  });

  it('protects admin endpoints and rate-limits failed logins', async () => {
    const created = await startedSession();
    const resetPath = `/api/admin/sessions/${created.sessionId}/reset`;

    expect((await request('POST', resetPath)).status).toBe(401);
    expect((await request('POST', resetPath, { token: created.playerToken })).status).toBe(401);

    const login = await request('POST', '/api/admin/login', { body: { password: 'booth-pass' } });
    expect(login.status).toBe(200);
    expect(login.body.expiresAtMs).toBeGreaterThan(Date.now());

    const reset = await request('POST', resetPath, { token: login.body.token });
    expect(reset.body.session).toMatchObject({ status: 'abandoned' });

    expect((await request('POST', '/api/admin/login', { body: { password: 'wrong' } })).status).toBe(401);
    expect((await request('POST', '/api/admin/login', { body: { password: 'wrong' } })).status).toBe(401);
    expect((await request('POST', '/api/admin/login', { body: { password: 'booth-pass' } })).status).toBe(429);
  });
});

describe('REST API without ADMIN_PASSWORD', () => {
  it('disables admin login', async () => {
    const temp = createTempDir('codeorxplode-api-noadmin-');
    const running = await startServer(temp.dir);

    const res = await fetch(`${running.baseUrl}/api/admin/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ password: '' }),
    });

    expect(res.status).toBe(503);
    await running.stop();
    temp.remove();
  });
});

describe('server restart', () => {
  it('preserves the session and its deadline', async () => {
    const temp = createTempDir('codeorxplode-restart-');
    const first = await startServer(temp.dir);
    const created = (await (
      await fetch(`${first.baseUrl}/api/sessions`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ nickname: 'Ana' }),
      })
    ).json()) as CreatedSessionBody;
    const started = (await (
      await fetch(`${first.baseUrl}/api/sessions/${created.sessionId}/start`, {
        method: 'POST',
        headers: { authorization: `Bearer ${created.playerToken}` },
      })
    ).json()) as { session: { deadlineAtMs: number } };
    await first.stop();

    const second = await startServer(temp.dir, { dbPath: first.dbPath });
    const after = (await (
      await fetch(`${second.baseUrl}/api/sessions/${created.sessionId}`, {
        headers: { authorization: `Bearer ${created.playerToken}` },
      })
    ).json()) as { session: { status: string; deadlineAtMs: number } };

    expect(after.session.status).toBe('playing');
    expect(after.session.deadlineAtMs).toBe(started.session.deadlineAtMs);
    await second.stop();
    temp.remove();
  });
});
