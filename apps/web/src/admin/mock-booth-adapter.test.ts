import { describe, expect, it } from 'vitest';
import { formatCountdownMs, formatDurationMs } from './format-ms';
import { MOCK_ADMIN_PASSWORD, createMockBoothAdapter } from './mock-booth-adapter';

describe('format-ms helpers', () => {
  it('formats durations and countdowns in mm:ss', () => {
    expect(formatDurationMs(92_400)).toBe('1:32.4');
    expect(formatDurationMs(-500)).toBe('0:00.0');
    expect(formatCountdownMs(1_065_000, 1_000_000)).toBe('01:05');
    expect(formatCountdownMs(1_000_000, 1_005_000)).toBe('00:00');
  });
});

describe('createMockBoothAdapter', () => {
  it('enforces admin login, logout, and rate-limiting after five failed attempts', async () => {
    let now = 1_800_000_000_000;
    const adapter = createMockBoothAdapter({ nowMs: () => now });

    expect((await adapter.getAuthState()).authenticated).toBe(false);

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const failed = await adapter.loginAdmin('wrong-password');
      expect(failed.ok).toBe(false);
      if (!failed.ok) {
        expect(failed.reason).toBe('invalid');
      }
    }

    const rateLimited = await adapter.loginAdmin(MOCK_ADMIN_PASSWORD);
    expect(rateLimited.ok).toBe(false);
    if (!rateLimited.ok) {
      expect(rateLimited.reason).toBe('rate-limited');
    }

    now += 15 * 60 * 1000 + 1;
    const success = await adapter.loginAdmin(MOCK_ADMIN_PASSWORD);
    expect(success.ok).toBe(true);
    expect((await adapter.getAuthState()).authenticated).toBe(true);

    await adapter.logoutAdmin();
    expect((await adapter.getAuthState()).authenticated).toBe(false);
  });

  it('supports multiple concurrent events with unique names and preserves history on close', async () => {
    const adapter = createMockBoothAdapter({ nowMs: () => 1_800_000_000_000 });
    const first = await adapter.getSettings();

    const second = await adapter.createEvent('Day 2 Main Stage');
    expect(second.eventId).not.toBe(first.eventId);
    expect((await adapter.listEvents()).length).toBe(2);

    await expect(adapter.createEvent('day 2 main stage')).rejects.toThrow(/already exists/i);

    await adapter.selectEvent(first.eventId);
    expect((await adapter.getSettings()).eventId).toBe(first.eventId);

    await adapter.closeEvent(first.eventId);
    const eventsAfterClose = await adapter.listEvents();
    const closedFirst = eventsAfterClose.find((item) => item.eventId === first.eventId);
    expect(closedFirst?.status).toBe('closed');
    expect((await adapter.getSettings()).eventId).toBe(second.eventId);
    expect((await adapter.getLeaderboard({ eventId: first.eventId, difficulty: 'normal' })).length).toBe(4);
  });

  it('marks itself as mock and keeps module types open-ended', async () => {
    const adapter = createMockBoothAdapter({ nowMs: () => 1_800_000_000_000 });
    expect(adapter.isMock).toBe(true);

    const catalog = await adapter.getModuleCatalog();
    expect(catalog.some((entry) => entry.moduleType === 'ide-inspection' && entry.productionReady)).toBe(true);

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
    expect(initialLeaderboard.length).toBe(4);

    const beforeReset = await adapter.getSpectatorSnapshot();
    expect(beforeReset.featuredSession).not.toBeNull();

    await adapter.resetSession(beforeReset.featuredSession!.sessionId);
    expect((await adapter.getLeaderboard({ difficulty: 'normal' })).length).toBe(4);

    await adapter.startRound('Margaret');
    await adapter.resetSpectator();
    expect((await adapter.getSpectatorSnapshot()).featuredSession).toBeNull();

    const oldSettings = await adapter.getSettings();
    const newSettings = await adapter.resetEvent('Day 2 Event');
    expect(newSettings.eventId).not.toBe(oldSettings.eventId);
    expect(newSettings.eventName).toBe('Day 2 Event');
    expect((await adapter.getLeaderboard({ eventId: oldSettings.eventId, difficulty: 'normal' })).length).toBe(4);
  });

  it('ranks defused rounds first with shared tie ranks and places exploded rounds after', async () => {
    const adapter = createMockBoothAdapter();
    const rows = await adapter.getLeaderboard({ difficulty: 'normal' });

    expect(rows.map((row) => row.playerName)).toEqual(['Linus', 'Grace', 'Margaret', 'Linus']);
    expect(rows.map((row) => row.rank)).toEqual([1, 1, 3, 4]);
    expect(rows[0]?.outcome).toBe('solved');
    expect(rows[3]?.outcome).toBe('failed');
  });

  it('updates reward policy quotas and blocks claims when window quota is exhausted', async () => {
    const adapter = createMockBoothAdapter({ nowMs: () => 1_800_000_000_000 });
    const updatedInventory = await adapter.updateRewardConfig({
      eventDurationMs: 12 * 60 * 60 * 1000,
      totalWindows: 6,
      items: [
        {
          rewardId: 'rew-kodee',
          initialStock: 6,
          thresholdDescription: 'Top score in each 2h window',
          enabled: true,
        },
        {
          rewardId: 'rew-sticker',
          initialStock: 60,
          thresholdDescription: 'Solve any Solo round',
          enabled: true,
        },
      ],
    });

    const kodee = updatedInventory.items.find((item) => item.rewardId === 'rew-kodee')!;
    expect(kodee.currentWindowQuota).toBe(1);
    expect(kodee.currentWindowRemaining).toBe(0);
    expect(kodee.availability).toBe('unavailable');

    const claims = await adapter.getRewardClaims();
    const kodeeClaim = claims.find((claim) => claim.claimId === 'claim-1')!;
    expect(kodeeClaim.status).toBe('unavailable');

    await expect(adapter.confirmRewardClaim('claim-1')).rejects.toThrow(/exhausted/i);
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
    expect(stats.totalRounds).toBe(4);
    expect(stats.solvedRounds).toBe(3);
    expect(stats.failedRounds).toBe(1);
    expect(stats.repeatPlays).toBe(1);

    const csv = await adapter.exportStatsCsv();
    const lines = csv.split('\n');
    expect(lines[0]).toContain('sessionId,eventId,playerName');
    expect(lines.length).toBe(5);
  });
});
