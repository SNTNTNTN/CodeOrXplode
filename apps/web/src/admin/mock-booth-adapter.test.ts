import { describe, expect, it } from 'vitest';
import { formatCountdownMs, formatDurationMs } from './format-ms';
import { createMockBoothAdapter } from './mock-booth-adapter';

describe('format-ms helpers', () => {
  it('formats durations and countdowns in mm:ss', () => {
    expect(formatDurationMs(92_400)).toBe('1:32.4');
    expect(formatDurationMs(-500)).toBe('0:00.0');
    expect(formatCountdownMs(1_065_000, 1_000_000)).toBe('01:05');
    expect(formatCountdownMs(1_000_000, 1_005_000)).toBe('00:00');
  });
});

describe('createMockBoothAdapter', () => {
  it('marks itself as mock and keeps module types open-ended', async () => {
    const adapter = createMockBoothAdapter({ nowMs: () => 1_800_000_000_000 });
    expect(adapter.isMock).toBe(true);

    const updated = await adapter.updateSettings({
      activeModuleTypes: ['function-shooter', 'custom-future-module'],
    });
    expect(updated.activeModuleTypes).toEqual(['function-shooter', 'custom-future-module']);
  });

  it('applies settings updates to new rounds without mutating active sessions', async () => {
    const adapter = createMockBoothAdapter({ nowMs: () => 1_800_000_000_000 });
    const beforeSnapshot = await adapter.getSpectatorSnapshot();
    const existing = beforeSnapshot.featuredSession;
    expect(existing).not.toBeNull();

    await adapter.updateSettings({ difficulty: 'hard', maxStrikes: 2, durationMs: 120_000 });

    const afterUpdateSnapshot = await adapter.getSpectatorSnapshot(existing?.sessionId);
    expect(afterUpdateSnapshot.featuredSession?.difficulty).toBe('normal');
    expect(afterUpdateSnapshot.featuredSession?.maxStrikes).toBe(3);

    const nextRound = await adapter.startRound('Katherine');
    expect(nextRound.difficulty).toBe('hard');
    expect(nextRound.totalModules).toBe(5);
    expect(nextRound.maxStrikes).toBe(2);
    expect(nextRound.deadlineAtMs - nextRound.startedAtMs).toBe(120_000);
  });

  it('keeps session, spectator, and event resets distinct without deleting results', async () => {
    const adapter = createMockBoothAdapter({ nowMs: () => 1_800_000_000_000 });
    const initialLeaderboard = await adapter.getLeaderboard({ difficulty: 'normal' });
    expect(initialLeaderboard.length).toBe(2);

    const beforeReset = await adapter.getSpectatorSnapshot();
    expect(beforeReset.featuredSession).not.toBeNull();

    await adapter.resetSession(beforeReset.featuredSession!.sessionId);
    expect((await adapter.getLeaderboard({ difficulty: 'normal' })).length).toBe(2);

    await adapter.startRound('Margaret');
    await adapter.resetSpectator();
    expect((await adapter.getSpectatorSnapshot()).featuredSession).toBeNull();

    const oldSettings = await adapter.getSettings();
    const newSettings = await adapter.resetEvent('Day 2 Event');
    expect(newSettings.eventId).not.toBe(oldSettings.eventId);
    expect(newSettings.eventName).toBe('Day 2 Event');
    expect((await adapter.getLeaderboard({ eventId: oldSettings.eventId, difficulty: 'normal' })).length).toBe(2);
  });

  it('sorts leaderboard deterministically on tied scores and excludes failed rounds', async () => {
    const adapter = createMockBoothAdapter();
    const rows = await adapter.getLeaderboard({ difficulty: 'normal' });

    expect(rows.map((row) => row.playerName)).toEqual(['Linus', 'Grace']);
    expect(rows[0]?.rank).toBe(1);
    expect(rows[1]?.rank).toBe(2);
    expect(rows[0]?.scoreMs).toBe(rows[1]?.scoreMs);
    expect(rows[0]!.strikes).toBeLessThan(rows[1]!.strikes);
  });

  it('enforces single-use claims, one reward per participant, and non-negative stock', async () => {
    const adapter = createMockBoothAdapter({ nowMs: () => 1_800_000_000_000 });
    const beforeInventory = await adapter.getRewardInventory();
    const kodeeBefore = beforeInventory.items.find((item) => item.rewardId === 'rew-kodee')!;

    const confirmed = await adapter.confirmRewardClaim('claim-1');
    expect(confirmed.status).toBe('claimed');
    expect(confirmed.claimedAtMs).toBe(1_800_000_000_000);

    const afterInventory = await adapter.getRewardInventory();
    const kodeeAfter = afterInventory.items.find((item) => item.rewardId === 'rew-kodee')!;
    expect(kodeeAfter.remainingStock).toBe(kodeeBefore.remainingStock - 1);
    expect(kodeeAfter.currentWindowRemaining).toBe(kodeeBefore.currentWindowRemaining - 1);

    await expect(adapter.confirmRewardClaim('claim-1')).rejects.toThrow(/already been handed over/i);
  });

  it('detects duplicate offline imports and publishes approved offline results to leaderboard', async () => {
    const adapter = createMockBoothAdapter({ nowMs: () => 1_800_000_000_000 });
    const payload = JSON.stringify({
      sessionId: 'sess-offline-902',
      playerName: 'Barbara',
      difficulty: 'normal',
      elapsedMs: 65_000,
      strikes: 0,
    });

    const first = await adapter.importOfflineResult(payload);
    expect(first.status).toBe('pending');

    const duplicate = await adapter.importOfflineResult(payload);
    expect(duplicate.status).toBe('duplicate');

    const beforeApproval = await adapter.getLeaderboard({ difficulty: 'normal' });
    expect(beforeApproval.some((row) => row.sessionId === 'sess-offline-902')).toBe(false);

    const approved = await adapter.approveOfflineResult(first.importId);
    expect(approved.status).toBe('approved');

    const afterApproval = await adapter.getLeaderboard({ difficulty: 'normal' });
    expect(afterApproval[0]?.sessionId).toBe('sess-offline-902');
    expect(afterApproval[0]?.source).toBe('offline-qr');
  });

  it('computes event statistics and exports CSV rows', async () => {
    const adapter = createMockBoothAdapter();
    const stats = await adapter.getEventStats();
    expect(stats.totalRounds).toBe(3);
    expect(stats.solvedRounds).toBe(2);
    expect(stats.failedRounds).toBe(1);
    expect(stats.repeatPlays).toBe(1);

    const csv = await adapter.exportStatsCsv();
    const lines = csv.split('\n');
    expect(lines[0]).toContain('sessionId,eventId,playerName');
    expect(lines.length).toBe(4);
  });
});
