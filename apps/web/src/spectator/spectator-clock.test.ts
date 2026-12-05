import { describe, expect, it } from 'vitest';
import {
  DEFAULT_STALE_THRESHOLD_MS,
  computeRemainingMs,
  computeServerOffsetMs,
  formatSpectatorTimer,
  isSnapshotStale,
} from './spectator-clock';

describe('spectator-clock', () => {
  it('computes server clock offset and remaining time clamped at zero', () => {
    const offset = computeServerOffsetMs(1_005_000, 1_000_000);
    expect(offset).toBe(5_000);
    expect(computeRemainingMs(1_185_000, 1_000_000, offset)).toBe(180_000);
    expect(computeRemainingMs(1_004_000, 1_000_000, offset)).toBe(0);
  });

  it('detects stale snapshots once the threshold elapses', () => {
    expect(isSnapshotStale(1_000_000, 1_009_999)).toBe(false);
    expect(isSnapshotStale(1_000_000, 1_000_000 + DEFAULT_STALE_THRESHOLD_MS)).toBe(true);
    expect(isSnapshotStale(1_000_000, 1_003_000, 2_500)).toBe(true);
  });

  it('formats countdown milliseconds as mm:ss ceiling seconds', () => {
    expect(formatSpectatorTimer(180_000)).toBe('03:00');
    expect(formatSpectatorTimer(29_400)).toBe('00:30');
    expect(formatSpectatorTimer(1)).toBe('00:01');
    expect(formatSpectatorTimer(0)).toBe('00:00');
    expect(formatSpectatorTimer(-1_000)).toBe('00:00');
  });
});
