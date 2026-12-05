import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openDatabase, runMigrations, type Db } from '../database/index.js';
import { createSessionService, SessionError, type SessionService, type SessionUpdate } from './index.js';
import { readSolution, wrongAnswerFor } from '../../test/helpers.js';

const START = 1_000_000;
const DURATION = 60_000;

describe('session service', () => {
  let db: Db;
  let clock: number;
  let service: SessionService;
  let updates: SessionUpdate[];

  function createService(): SessionService {
    const created = createSessionService({
      db,
      now: () => clock,
      roundSettings: { durationMs: DURATION, maxStrikes: 2, strikePenaltyMs: 15_000 },
    });
    created.subscribe((update) => updates.push(update));
    return created;
  }

  function createStarted() {
    const created = service.create({ nickname: 'Ana', participantId: 'participant-1' });
    service.start(created.sessionId, created.playerToken);
    return created;
  }

  function act(created: { sessionId: string; playerToken: string }, actionId: string, payload: unknown, revision?: number) {
    return service.submitAction(created.sessionId, created.playerToken, {
      actionId,
      moduleId: 'test-module',
      revision: revision ?? service.get(created.sessionId).revision,
      payload,
    });
  }

  function countRows(table: string): number {
    return (db.prepare(`SELECT COUNT(*) AS count FROM ${table}`).get() as { count: number }).count;
  }

  beforeEach(() => {
    db = openDatabase(':memory:');
    runMigrations(db);
    clock = START;
    updates = [];
    service = createService();
  });

  afterEach(() => {
    service.close();
    db.close();
  });

  it('creates a waiting session without exposing the seed or solution', () => {
    const created = service.create({ nickname: '  Ana  ', difficulty: 'easy' });

    expect(created.playerToken).toMatch(/^[\w-]{43}$/);
    expect(created.session).toMatchObject({
      nickname: 'Ana',
      difficulty: 'easy',
      status: 'waiting',
      revision: 0,
      strikes: 0,
      startedAtMs: null,
      deadlineAtMs: null,
    });
    expect(created.session.modules).toEqual([
      { instanceId: 'test-module-0', moduleId: 'test-module', face: 'front', slot: 0, publicState: { solved: false } },
    ]);
    expect(JSON.stringify(created.session)).not.toMatch(/solution|seed/);
  });

  it('rejects invalid create input', () => {
    expect(() => service.create({ nickname: '' })).toThrow(SessionError);
    expect(() => service.create({ nickname: 'x'.repeat(25) })).toThrow(/nickname/);
    expect(() => service.create({ nickname: 'Ana', difficulty: 'impossible' })).toThrow(/difficulty/);
  });

  it('starts a round with a server deadline and publishes game:started', () => {
    const created = service.create({ nickname: 'Ana' });
    const { session, events } = service.start(created.sessionId, created.playerToken);

    expect(session).toMatchObject({ status: 'playing', startedAtMs: START, deadlineAtMs: START + DURATION, serverTimeMs: START });
    expect(events).toEqual([{ type: 'game:started' }]);
    expect(updates.map((update) => update.events)).toEqual([[{ type: 'game:started' }]]);
  });

  it('treats a second start as a no-op', () => {
    const created = createStarted();
    clock += 5_000;

    const again = service.start(created.sessionId, created.playerToken);
    expect(again.events).toEqual([]);
    expect(again.session.startedAtMs).toBe(START);
  });

  it('rejects calls with a wrong token or unknown session', () => {
    const created = service.create({ nickname: 'Ana' });

    expect(() => service.start(created.sessionId, 'wrong-token')).toThrow(expect.objectContaining({ code: 'UNAUTHORIZED' }));
    expect(() => service.start(created.sessionId, undefined)).toThrow(expect.objectContaining({ code: 'UNAUTHORIZED' }));
    expect(() => service.start('missing', created.playerToken)).toThrow(expect.objectContaining({ code: 'NOT_FOUND' }));
    expect(() =>
      service.submitAction(created.sessionId, 'wrong-token', { actionId: 'a1', moduleId: 'test-module', revision: 0, payload: 1 }),
    ).toThrow(expect.objectContaining({ code: 'UNAUTHORIZED' }));
  });

  it('rejects actions before the round starts', () => {
    const created = service.create({ nickname: 'Ana' });
    const outcome = act(created, 'a1', 1);

    expect(outcome).toMatchObject({ accepted: false, rejectionReason: 'ROUND_NOT_ACTIVE' });
  });

  it('solves the round, finishes it and stores the result', () => {
    const created = createStarted();
    clock += 12_345;

    const outcome = act(created, 'a1', readSolution(db, created.sessionId));

    expect(outcome.accepted).toBe(true);
    expect(outcome.events).toEqual([
      { type: 'module:action', moduleId: 'test-module', hit: true },
      { type: 'module:solved', moduleId: 'test-module' },
      { type: 'game:finished', status: 'solved', reason: 'completed', scoreMs: 12_345 },
    ]);
    expect(outcome.session).toMatchObject({ status: 'solved', scoreMs: 12_345, endedAtMs: START + 12_345, revision: 1 });
    expect(db.prepare('SELECT player_name, outcome, score, time_ms, strikes, solved_modules, difficulty FROM results').get()).toEqual({
      player_name: 'Ana',
      outcome: 'won',
      score: 12_345,
      time_ms: 12_345,
      strikes: 0,
      solved_modules: 1,
      difficulty: 'easy',
    });
    expect(db.prepare('SELECT status FROM sessions').get()).toEqual({ status: 'won' });
  });

  it('counts a wrong answer as a strike and adds the penalty to the score', () => {
    const created = createStarted();
    const solution = readSolution(db, created.sessionId);

    const miss = act(created, 'a1', wrongAnswerFor(solution));
    expect(miss.accepted).toBe(true);
    expect(miss.events).toEqual([
      { type: 'module:action', moduleId: 'test-module', hit: false },
      { type: 'game:strike', strikes: 1 },
    ]);

    clock += 10_000;
    const hit = act(created, 'a2', solution);
    expect(hit.session).toMatchObject({ status: 'solved', strikes: 1, scoreMs: 25_000 });
  });

  it('fails the round at the strike limit', () => {
    const created = createStarted();
    const wrong = wrongAnswerFor(readSolution(db, created.sessionId));

    act(created, 'a1', wrong);
    const outcome = act(created, 'a2', wrong);

    expect(outcome.session).toMatchObject({ status: 'failed', reason: 'max-strikes', strikes: 2 });
    expect(db.prepare('SELECT outcome, solved_modules FROM results').get()).toEqual({ outcome: 'lost', solved_modules: 0 });
  });

  it('does not change state for a duplicate actionId', () => {
    const created = createStarted();
    const wrong = wrongAnswerFor(readSolution(db, created.sessionId));
    act(created, 'a1', wrong);
    const before = service.get(created.sessionId);
    updates = [];

    const duplicate = act(created, 'a1', wrong);

    expect(duplicate).toMatchObject({ accepted: false, rejectionReason: 'DUPLICATE_ACTION', events: [] });
    expect(service.get(created.sessionId)).toEqual(before);
    expect(countRows('actions')).toBe(1);
    expect(updates).toEqual([]);
  });

  it('rejects an actionId already used in another session', () => {
    const first = createStarted();
    const second = createStarted();
    act(first, 'shared-id', wrongAnswerFor(readSolution(db, first.sessionId)));

    expect(act(second, 'shared-id', readSolution(db, second.sessionId))).toMatchObject({
      accepted: false,
      rejectionReason: 'DUPLICATE_ACTION',
    });
  });

  it('rejects stale revisions, unknown modules, solved modules and invalid payloads', () => {
    const created = createStarted();
    const solution = readSolution(db, created.sessionId);

    expect(act(created, 'a1', solution, 5)).toMatchObject({ rejectionReason: 'STALE_REVISION' });
    expect(
      service.submitAction(created.sessionId, created.playerToken, { actionId: 'a2', moduleId: 'wires', revision: 0, payload: 1 }),
    ).toMatchObject({ rejectionReason: 'MODULE_NOT_FOUND' });
    expect(act(created, 'a3', 'not-a-number')).toMatchObject({ rejectionReason: 'INVALID_ACTION' });
    expect(countRows('actions')).toBe(0);
    expect(service.get(created.sessionId).revision).toBe(0);
  });

  it('rejects malformed action fields', () => {
    const created = createStarted();

    expect(() =>
      service.submitAction(created.sessionId, created.playerToken, { actionId: '', moduleId: 'test-module', revision: 0 }),
    ).toThrow(/actionId/);
    expect(() =>
      service.submitAction(created.sessionId, created.playerToken, { actionId: 'a1', moduleId: 'test-module', revision: -1 }),
    ).toThrow(/revision/);
  });

  it('rejects an action after the deadline and finishes the round as expired', () => {
    const created = createStarted();
    clock = START + DURATION;

    const outcome = act(created, 'late', readSolution(db, created.sessionId), 0);

    expect(outcome).toMatchObject({ accepted: false, rejectionReason: 'TIME_EXPIRED' });
    expect(outcome.events).toEqual([{ type: 'game:finished', status: 'failed', reason: 'expired', scoreMs: DURATION }]);
    expect(outcome.session.status).toBe('failed');
    expect(countRows('actions')).toBe(0);
    expect(db.prepare('SELECT outcome FROM results').get()).toEqual({ outcome: 'lost' });
  });

  it('expires an overdue round when it is read', () => {
    const created = createStarted();
    clock = START + DURATION + 1;

    expect(service.get(created.sessionId)).toMatchObject({ status: 'failed', reason: 'expired', endedAtMs: START + DURATION });
    expect(updates.at(-1)?.events).toEqual([{ type: 'game:finished', status: 'failed', reason: 'expired', scoreMs: DURATION }]);
  });

  it('keeps the session and deadline after a restart', () => {
    const created = createStarted();
    act(created, 'a1', wrongAnswerFor(readSolution(db, created.sessionId)));
    service.close();

    clock += 1_000;
    service = createService();
    service.resumeActiveSessions();

    expect(service.get(created.sessionId)).toMatchObject({ status: 'playing', strikes: 1, deadlineAtMs: START + DURATION });
    expect(act(created, 'a2', readSolution(db, created.sessionId)).session.status).toBe('solved');
  });

  it('expires rounds whose deadline passed while the server was down', () => {
    const created = createStarted();
    service.close();

    clock = START + DURATION + 5_000;
    updates = [];
    service = createService();
    service.resumeActiveSessions();

    expect(updates.map((update) => update.sessionId)).toEqual([created.sessionId]);
    expect(db.prepare('SELECT status FROM sessions').get()).toEqual({ status: 'lost' });
  });

  it('abandons a session on reset and excludes it from the active list', () => {
    const created = createStarted();
    const other = service.create({ nickname: 'Bo' });

    const { session, events } = service.reset(created.sessionId);

    expect(session).toMatchObject({ status: 'abandoned', reason: 'abandoned' });
    expect(events).toEqual([{ type: 'game:finished', status: 'abandoned', reason: 'abandoned', scoreMs: null }]);
    expect(service.listActive().map((view) => view.sessionId)).toEqual([other.sessionId]);
    expect(act(created, 'a1', 1)).toMatchObject({ rejectionReason: 'ROUND_NOT_ACTIVE' });
    expect(countRows('results')).toBe(0);
  });
});

describe('deadline timer', () => {
  it('finishes a round at its deadline without any request', async () => {
    const db = openDatabase(':memory:');
    runMigrations(db);
    const service = createSessionService({ db, roundSettings: { durationMs: 40 } });
    const finished = new Promise<SessionUpdate>((resolve) => {
      service.subscribe((update) => {
        if (update.events.some((event) => event.type === 'game:finished')) resolve(update);
      });
    });

    const created = service.create({ nickname: 'Ana' });
    service.start(created.sessionId, created.playerToken);

    const update = await finished;
    expect(update.session).toMatchObject({ status: 'failed', reason: 'expired' });
    service.close();
    db.close();
  });
});
