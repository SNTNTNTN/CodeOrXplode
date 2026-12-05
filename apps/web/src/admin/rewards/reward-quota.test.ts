import { describe, expect, it } from 'vitest';
import {
  calculateRewardWindowStatus,
  computeWindowQuotas,
  simulateRewardSchedule,
} from './reward-quota';

describe('reward-quota', () => {
  it('splits initial stock evenly across windows and assigns remainder to earlier windows', () => {
    expect(computeWindowQuotas(10, 4)).toEqual([3, 3, 2, 2]);
    expect(computeWindowQuotas(12, 6)).toEqual([2, 2, 2, 2, 2, 2]);
    expect(computeWindowQuotas(2, 6)).toEqual([1, 1, 0, 0, 0, 0]);
    expect(computeWindowQuotas(0, 6)).toEqual([0, 0, 0, 0, 0, 0]);
  });

  it('carries unused past quota forward without borrowing from future windows', () => {
    const window0Exhausted = calculateRewardWindowStatus({
      initialStock: 10,
      totalWindows: 4,
      currentWindowIndex: 0,
      claimedBeforeWindow: 0,
      claimedInCurrentWindow: 3,
      enabled: true,
    });
    expect(window0Exhausted.currentWindowRemaining).toBe(0);
    expect(window0Exhausted.remainingStock).toBe(7);
    expect(window0Exhausted.availability).toBe('unavailable');

    const window1WithCarryover = calculateRewardWindowStatus({
      initialStock: 10,
      totalWindows: 4,
      currentWindowIndex: 1,
      claimedBeforeWindow: 1,
      claimedInCurrentWindow: 0,
      enabled: true,
    });
    expect(window1WithCarryover.currentWindowQuota).toBe(3);
    expect(window1WithCarryover.carryoverFromPrevious).toBe(2);
    expect(window1WithCarryover.currentWindowRemaining).toBe(5);
    expect(window1WithCarryover.availability).toBe('available');
  });

  it('passes a 24-hour 6-window simulation with bursts and quiet periods', () => {
    const kodeeSimulation = simulateRewardSchedule(14, [10, 0, 1, 8, 2, 5]);
    expect(kodeeSimulation.windows.length).toBe(6);

    for (const windowResult of kodeeSimulation.windows) {
      expect(windowResult.remainingStockAfter).toBeGreaterThanOrEqual(0);
      expect(windowResult.issued).toBeLessThanOrEqual(windowResult.windowCap);
    }

    expect(kodeeSimulation.windows[0]?.baseQuota).toBe(3);
    expect(kodeeSimulation.windows[0]?.issued).toBe(3);
    expect(kodeeSimulation.windows[0]?.rejected).toBe(7);
    expect(kodeeSimulation.windows[0]?.endedUnavailable).toBe(true);

    expect(kodeeSimulation.windows[1]?.issued).toBe(0);
    expect(kodeeSimulation.windows[2]?.carryoverIn).toBe(3);
    expect(kodeeSimulation.windows[2]?.issued).toBe(1);

    expect(kodeeSimulation.windows[3]?.carryoverIn).toBe(4);
    expect(kodeeSimulation.windows[3]?.windowCap).toBe(6);
    expect(kodeeSimulation.windows[3]?.issued).toBe(6);
    expect(kodeeSimulation.windows[3]?.rejected).toBe(2);

    expect(kodeeSimulation.totalIssued).toBe(14);
    expect(kodeeSimulation.finalRemainingStock).toBe(0);

    const stickerSimulation = simulateRewardSchedule(120, [50, 10, 5, 60, 15, 25]);
    expect(stickerSimulation.windows[0]?.issued).toBe(20);
    expect(stickerSimulation.windows[0]?.endedUnavailable).toBe(true);
    expect(stickerSimulation.totalIssued).toBeLessThanOrEqual(120);
    expect(stickerSimulation.finalRemainingStock).toBeGreaterThanOrEqual(0);
  });

  it('marks disabled rewards as unavailable and issues zero stock', () => {
    const simulation = simulateRewardSchedule(10, [5, 5, 5, 5], false);
    expect(simulation.totalIssued).toBe(0);
    expect(simulation.finalRemainingStock).toBe(10);
    expect(simulation.windows.every((windowResult) => windowResult.endedUnavailable)).toBe(true);
  });
});
