import { IDBFactory } from 'fake-indexeddb';
import { afterEach, describe, expect, it } from 'vitest';
import { openOfflineStorage, type OfflineStorage, type PendingAction } from './storage.js';
import { reconcilePendingActions, type ReconcileTransport, type ServerActionRequest } from './sync.js';

interface FakeSession {
  revision: number;
  status: string;
}

const opened: OfflineStorage[] = [];

afterEach(() => {
  opened.splice(0).forEach((storage) => storage.close());
});

async function storageWith(...actionIds: string[]): Promise<OfflineStorage> {
  const storage = await openOfflineStorage({ factory: new IDBFactory() });
  opened.push(storage);
  for (const [index, actionId] of actionIds.entries()) {
    const action: PendingAction = { sessionId: 's1', actionId, moduleId: 'test-module', payload: index, queuedAt: index };
    await storage.enqueuePendingAction(action);
  }
  return storage;
}

function fakeServer(initial: FakeSession, options: { seen?: string[]; rejectWith?: Record<string, string>; bumpBeforeFirstSend?: number } = {}) {
  const session = { ...initial };
  const seen = new Set(options.seen);
  const sent: ServerActionRequest[] = [];
  let bumps = options.bumpBeforeFirstSend ?? 0;
  const transport: ReconcileTransport<FakeSession> = {
    fetchSession: async () => ({ ...session }),
    async sendAction(_sessionId, action) {
      sent.push(action);
      if (bumps > 0) {
        bumps -= 1;
        session.revision += 1;
      }
      if (seen.has(action.actionId)) return { accepted: false, rejectionReason: 'DUPLICATE_ACTION', session: { ...session } };
      if (action.revision !== session.revision) return { accepted: false, rejectionReason: 'STALE_REVISION', session: { ...session } };
      const rejection = options.rejectWith?.[action.actionId];
      if (rejection === 'TIME_EXPIRED') session.status = 'failed';
      if (rejection) return { accepted: false, rejectionReason: rejection, session: { ...session } };
      seen.add(action.actionId);
      session.revision += 1;
      return { accepted: true, session: { ...session } };
    },
  };
  return { transport, sent, session };
}

describe('reconcilePendingActions', () => {
  it('replays pending actions in order at the current server revision', async () => {
    const storage = await storageWith('a', 'b');
    const server = fakeServer({ revision: 4, status: 'playing' });

    const result = await reconcilePendingActions(storage, server.transport, 's1');

    expect(server.sent.map((action) => [action.actionId, action.revision])).toEqual([['a', 4], ['b', 5]]);
    expect(result.applied).toEqual(['a', 'b']);
    expect(result.session.revision).toBe(6);
    expect(await storage.listPendingActions('s1')).toEqual([]);
  });

  it('does not apply an action twice when the server already received it', async () => {
    const storage = await storageWith('a', 'b');
    const server = fakeServer({ revision: 5, status: 'playing' }, { seen: ['a'] });

    const result = await reconcilePendingActions(storage, server.transport, 's1');

    expect(result.duplicates).toEqual(['a']);
    expect(result.applied).toEqual(['b']);
    expect(server.session.revision).toBe(6);
    expect(await storage.listPendingActions('s1')).toEqual([]);
  });

  it('retries once with the fresh revision after a stale revision', async () => {
    const storage = await storageWith('a');
    const server = fakeServer({ revision: 1, status: 'playing' }, { bumpBeforeFirstSend: 1 });

    const result = await reconcilePendingActions(storage, server.transport, 's1');

    expect(server.sent.map((action) => action.revision)).toEqual([1, 2]);
    expect(result.applied).toEqual(['a']);
  });

  it('keeps actions queued when the revision keeps moving', async () => {
    const storage = await storageWith('a', 'b');
    const server = fakeServer({ revision: 1, status: 'playing' }, { bumpBeforeFirstSend: 2 });

    const result = await reconcilePendingActions(storage, server.transport, 's1');

    expect(result.remaining).toEqual(['a', 'b']);
    expect((await storage.listPendingActions('s1')).map((action) => action.actionId)).toEqual(['a', 'b']);
  });

  it('drops actions the server rejects and everything after the round ends', async () => {
    const storage = await storageWith('bad', 'late', 'after');
    const server = fakeServer({ revision: 0, status: 'playing' }, { rejectWith: { bad: 'INVALID_ACTION', late: 'TIME_EXPIRED' } });

    const result = await reconcilePendingActions(storage, server.transport, 's1');

    expect(result.dropped).toEqual([
      { actionId: 'bad', reason: 'INVALID_ACTION' },
      { actionId: 'late', reason: 'TIME_EXPIRED' },
      { actionId: 'after', reason: 'ROUND_NOT_ACTIVE' },
    ]);
    expect(server.sent.map((action) => action.actionId)).toEqual(['bad', 'late']);
    expect(await storage.listPendingActions('s1')).toEqual([]);
  });

  it('leaves the queue intact when the network fails mid-sync', async () => {
    const storage = await storageWith('a', 'b');
    const server = fakeServer({ revision: 0, status: 'playing' });
    const flaky: ReconcileTransport<FakeSession> = {
      fetchSession: server.transport.fetchSession,
      async sendAction(sessionId, action) {
        if (action.actionId === 'b') throw new Error('offline');
        return server.transport.sendAction(sessionId, action);
      },
    };

    await expect(reconcilePendingActions(storage, flaky, 's1')).rejects.toThrow('offline');
    expect((await storage.listPendingActions('s1')).map((action) => action.actionId)).toEqual(['b']);

    const retry = await reconcilePendingActions(storage, server.transport, 's1');
    expect(retry.applied).toEqual(['b']);
    expect(server.session.revision).toBe(2);
  });
});
