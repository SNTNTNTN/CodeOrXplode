export const DEFAULT_STALE_THRESHOLD_MS = 10_000;

export function computeServerOffsetMs(serverTimeMs: number, clientNowMs: number): number {
  return serverTimeMs - clientNowMs;
}

export function computeRemainingMs(
  deadlineAtMs: number,
  clientNowMs: number,
  serverOffsetMs: number,
): number {
  const estimatedServerNowMs = clientNowMs + serverOffsetMs;
  return Math.max(0, deadlineAtMs - estimatedServerNowMs);
}

export function isSnapshotStale(
  lastUpdatedAtMs: number,
  nowMs: number,
  thresholdMs = DEFAULT_STALE_THRESHOLD_MS,
): boolean {
  return nowMs - lastUpdatedAtMs >= thresholdMs;
}

export function formatSpectatorTimer(remainingMs: number): string {
  const clampedMs = Math.max(0, remainingMs);
  const totalSeconds = Math.ceil(clampedMs / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function formatSpectatorTimerWithCentiseconds(remainingMs: number): {
  readonly main: string;
  readonly centiseconds: string;
} {
  const clampedMs = Math.max(0, Math.floor(remainingMs));
  const totalSeconds = Math.floor(clampedMs / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  const centiseconds = Math.floor((clampedMs % 1000) / 10);
  return {
    main: `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`,
    centiseconds: `.${String(centiseconds).padStart(2, '0')}`,
  };
}

