import { ENGINE_VERSION, type RoundSettings } from '@codeorxplode/game-engine';
import { describe, expect, it } from 'vitest';
import {
  applyOfflineMove,
  createOfflineRound,
  getRemainingMs,
  OfflineEngineVersionError,
  startOfflineRound,
  syncOfflineClock,
  type OfflineRound,
} from './offline-round.js';

const SETTINGS: RoundSettings = { durationMs: 60_000, maxStrikes: 3, strikePenaltyMs: 15_000, mode: 'solo', difficulty: 'easy' };
const START = 1_000_000;

function startedRound(): OfflineRound {
  return startOfflineRound(createOfflineRound({ sessionId: 'local-1', seed: 'seed-1', difficulty: 'easy' }), SETTINGS, START);
}

function solutionOf(record: OfflineRound): number {
  return record.round.snapshot.modules[0]!.solution as number;
}

describe('offline round', () => {
  it('generates the same modules as the shared engine for a seed', () => {
    const first = createOfflineRound({ sessionId: 'a', seed: 'same-seed', difficulty: 'easy' });
    const second = createOfflineRound({ sessionId: 'b', seed: 'same-seed', difficulty: 'easy' });

    expect(first.engineVersion).toBe(ENGINE_VERSION);
    expect(first.round.status).toBe('waiting');
    expect(first.round.snapshot.modules).toEqual(second.round.snapshot.modules);
    expect(first.placements.map((placement) => placement.moduleId)).toEqual(['test-module']);
  });

  it('completes a round locally and logs every accepted action', () => {
    let record = startedRound();
    const wrong = (solutionOf(record) + 1) % 10;

    const miss = applyOfflineMove(record, { actionId: 'a1', moduleId: 'test-module', payload: wrong }, START + 1_000);
    expect(miss.accepted).toBe(true);
    record = miss.record;
    expect(record.round.strikes).toBe(1);

    const hit = applyOfflineMove(record, { actionId: 'a2', moduleId: 'test-module', payload: solutionOf(record) }, START + 5_000);
    record = hit.record;

    expect(hit.accepted).toBe(true);
    expect(record.round.status).toBe('solved');
    expect(record.round.status === 'solved' && record.round.scoreMs).toBe(5_000 + 15_000);
    expect(record.actionLog.map((entry) => [entry.actionId, entry.revision, entry.at])).toEqual([
      ['a1', 0, START + 1_000],
      ['a2', 1, START + 5_000],
    ]);
  });

  it('ignores a repeated action id', () => {
    const wrong = (solutionOf(startedRound()) + 1) % 10;
    const first = applyOfflineMove(startedRound(), { actionId: 'dup', moduleId: 'test-module', payload: wrong }, START + 10);
    const repeat = applyOfflineMove(first.record, { actionId: 'dup', moduleId: 'test-module', payload: wrong }, START + 20);

    expect(repeat.accepted).toBe(false);
    expect(repeat.record.round.strikes).toBe(1);
    expect(repeat.record.actionLog).toHaveLength(1);
  });

  it('rejects malformed moves without logging them', () => {
    const result = applyOfflineMove(startedRound(), { actionId: 'bad', moduleId: 'test-module', payload: 'nope' }, START + 10);

    expect(result.accepted).toBe(false);
    expect(result.record.actionLog).toEqual([]);
  });

  it('keeps the timer running across a refresh using the absolute deadline', () => {
    const record = startedRound();
    const restored: OfflineRound = structuredClone(record);

    expect(getRemainingMs(syncOfflineClock(restored, START + 45_000), START + 45_000)).toBe(15_000);
    const expired = syncOfflineClock(restored, START + 61_000);
    expect(expired.round.status).toBe('failed');
    expect(expired.round.status === 'failed' && expired.round.reason).toBe('expired');
    expect(getRemainingMs(expired, START + 61_000)).toBe(0);
  });

  it('rejects a move made after the deadline', () => {
    const record = startedRound();
    const late = applyOfflineMove(record, { actionId: 'late', moduleId: 'test-module', payload: solutionOf(record) }, START + 60_000);

    expect(late.accepted).toBe(false);
    expect(late.record.round.status).toBe('failed');
    expect(late.record.actionLog).toEqual([]);
  });

  it('refuses to resume a round saved by a different engine version', () => {
    const record = startedRound();
    const outdated: OfflineRound = { ...record, engineVersion: '0.0.1' };

    expect(() => syncOfflineClock(outdated, START + 1)).toThrow(OfflineEngineVersionError);
    expect(() => applyOfflineMove(outdated, { actionId: 'x', moduleId: 'test-module', payload: 1 }, START + 1)).toThrow(
      OfflineEngineVersionError,
    );
  });
});
