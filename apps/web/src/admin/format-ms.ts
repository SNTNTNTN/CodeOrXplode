export function formatDurationMs(ms: number): string {
  const clampedMs = Math.max(0, Math.round(ms));
  const totalSeconds = Math.floor(clampedMs / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  const tenths = Math.floor((clampedMs % 1000) / 100);
  const paddedSeconds = String(seconds).padStart(2, '0');
  return `${minutes}:${paddedSeconds}.${tenths}`;
}

export function formatCountdownMs(deadlineAtMs: number, serverTimeMs: number): string {
  const remainingMs = Math.max(0, deadlineAtMs - serverTimeMs);
  const totalSeconds = Math.ceil(remainingMs / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}
