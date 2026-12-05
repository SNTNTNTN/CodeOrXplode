import { IDBFactory } from 'fake-indexeddb';
import type { RoundSettings } from '@codeorxplode/game-engine';
import { afterEach, describe, expect, it } from 'vitest';
import { applyOfflineMove, createOfflineRound, startOfflineRound } from './offline-round.js';
import { resumeActiveOfflineRound, saveActiveOfflineRound } from './offline-session.js';
import { openOfflineStorage, type OfflineStorage, type PendingAction } from './storage.js';

const SETTINGS: RoundSettings = { durationMs: 60_000, maxStrikes: 3, strikePenaltyMs: 15_000, mode: 'solo', difficulty: 'easy' };
const START = 2_000_000;
const opened: OfflineStorage[] = [];

async function open(factory: IDBFactory): Promise<OfflineStorage> {
  const storage = await openOfflineStorage({ factory });
  opened.push(storage);
  return storage;
}

function pending(actionId: string, queuedAt: number, sessionId = 's1'): PendingAction {
  return { sessionId, actionId, moduleId: 'test-module', payload: { value: actionId }, queuedAt };
}

afterEach(() => {
  opened.splice(0).forEach((storage) => storage.close());
});

describe('offline storage', () => {
  it('restores the active round, its action log and deadline after a reload', async () => {
    const factory = new IDBFactory();
    const started = startOfflineRound(createOfflineRound({ sessionId: 'local-7', seed: 'seed-7', difficulty: 'easy' }), SETTINGS, START);
    const { record } = applyOfflineMove(started, { actionId: 'm1', moduleId: 'test-module', payload: 99 }, START + 10);
    const wrong = (Number(record.round.snapshot.modules[0]!.solution) + 1) % 10;
    const { record: played } = applyOfflineMove(record, { actionId: 'm2', moduleId: 'test-module', payload: wrong }, START + 20);

    const before = await open(factory);
    await saveActiveOfflineRound(before, played);
    before.close();

    const after = await open(factory);
    const resumed = await resumeActiveOfflineRound(after, START + 30_000);

    expect(resumed?.sessionId).toBe('local-7');
    expect(resumed?.round.status).toBe('playing');
    expect(resumed?.round.status === 'playing' && resumed.round.deadline).toBe(START + 60_000);
    expect(resumed?.round.strikes).toBe(1);
    expect(resumed?.actionLog.map((entry) => entry.actionId)).toEqual(['m2']);
  });

  it('expires a round whose deadline passed while the page was closed', async () => {
    const factory = new IDBFactory();
    const storage = await open(factory);
    const started = startOfflineRound(createOfflineRound({ sessionId: 'local-8', seed: 'seed-8', difficulty: 'easy' }), SETTINGS, START);
    await saveActiveOfflineRound(storage, started);

    const resumed = await resumeActiveOfflineRound(storage, START + 120_000);

    expect(resumed?.round.status).toBe('failed');
    expect((await storage.loadRound('local-8'))?.round.status).toBe('failed');
  });

  it('returns nothing when no round is active', async () => {
    expect(await resumeActiveOfflineRound(await open(new IDBFactory()), START)).toBeUndefined();
  });

  it('keeps pending actions in queue order and ignores repeated action ids', async () => {
    const storage = await open(new IDBFactory());

    expect(await storage.enqueuePendingAction(pending('b', 5))).toBe(true);
    expect(await storage.enqueuePendingAction(pending('a', 1))).toBe(true);
    expect(await storage.enqueuePendingAction(pending('b', 9))).toBe(false);
    await storage.enqueuePendingAction(pending('other', 2, 's2'));

    expect(await storage.listPendingActions('s1')).toEqual([pending('b', 5), pending('a', 1)]);

    await storage.removePendingAction('b');
    await storage.removePendingAction('missing');
    expect((await storage.listPendingActions('s1')).map((action) => action.actionId)).toEqual(['a']);
    expect((await storage.listPendingActions('s2')).map((action) => action.actionId)).toEqual(['other']);
  });

  it('stores configuration values and deletes rounds', async () => {
    const storage = await open(new IDBFactory());
    await storage.saveConfig('settings', { difficulty: 'hard' });
    await storage.saveRound(createOfflineRound({ sessionId: 'gone', seed: 'x', difficulty: 'easy' }));
    await storage.deleteRound('gone');

    expect(await storage.loadConfig('settings')).toEqual({ difficulty: 'hard' });
    expect(await storage.loadConfig('missing')).toBeUndefined();
    expect(await storage.listRounds()).toEqual([]);
  });

  it('fails clearly when IndexedDB is unavailable', async () => {
    await expect(openOfflineStorage({ factory: undefined as unknown as IDBFactory, name: 'x' })).rejects.toThrow(
      /IndexedDB is not available/,
    );
  });
});
