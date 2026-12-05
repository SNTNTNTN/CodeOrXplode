export interface RewardWindowCalculationInput {
  readonly initialStock: number;
  readonly totalWindows: number;
  readonly currentWindowIndex: number;
  readonly claimedBeforeWindow: number;
  readonly claimedInCurrentWindow: number;
  readonly enabled: boolean;
}

export interface RewardWindowStatus {
  readonly baseQuotas: readonly number[];
  readonly currentWindowQuota: number;
  readonly carryoverFromPrevious: number;
  readonly currentWindowRemaining: number;
  readonly remainingStock: number;
  readonly availability: 'available' | 'unavailable';
}

export interface RewardSimulationWindowResult {
  readonly windowIndex: number;
  readonly baseQuota: number;
  readonly carryoverIn: number;
  readonly windowCap: number;
  readonly requested: number;
  readonly issued: number;
  readonly rejected: number;
  readonly remainingStockAfter: number;
  readonly endedUnavailable: boolean;
}

export interface RewardSimulationResult {
  readonly windows: readonly RewardSimulationWindowResult[];
  readonly totalIssued: number;
  readonly totalRejected: number;
  readonly finalRemainingStock: number;
}

export function computeWindowQuotas(initialStock: number, totalWindows: number): number[] {
  const safeStock = Math.max(0, Math.floor(initialStock));
  const safeWindows = Math.max(1, Math.floor(totalWindows));
  const base = Math.floor(safeStock / safeWindows);
  const remainder = safeStock % safeWindows;

  return Array.from({ length: safeWindows }, (_, index) => base + (index < remainder ? 1 : 0));
}

export function calculateRewardWindowStatus(input: RewardWindowCalculationInput): RewardWindowStatus {
  const safeStock = Math.max(0, Math.floor(input.initialStock));
  const baseQuotas = computeWindowQuotas(safeStock, input.totalWindows);
  const clampedIndex = Math.max(0, Math.min(baseQuotas.length - 1, Math.floor(input.currentWindowIndex)));
  const claimedBefore = Math.max(0, Math.floor(input.claimedBeforeWindow));
  const claimedNow = Math.max(0, Math.floor(input.claimedInCurrentWindow));
  const totalClaimed = claimedBefore + claimedNow;

  let releasedBeforeCurrent = 0;
  for (let index = 0; index < clampedIndex; index += 1) {
    releasedBeforeCurrent += baseQuotas[index] ?? 0;
  }

  const currentWindowQuota = baseQuotas[clampedIndex] ?? 0;
  const cumulativeReleased = releasedBeforeCurrent + currentWindowQuota;
  const carryoverFromPrevious = Math.max(0, releasedBeforeCurrent - claimedBefore);
  const remainingStock = Math.max(0, safeStock - totalClaimed);
  const currentWindowRemaining = Math.max(0, Math.min(remainingStock, cumulativeReleased - totalClaimed));
  const availability = input.enabled && remainingStock > 0 && currentWindowRemaining > 0 ? 'available' : 'unavailable';

  return {
    baseQuotas,
    currentWindowQuota,
    carryoverFromPrevious,
    currentWindowRemaining,
    remainingStock,
    availability,
  };
}

export function simulateRewardSchedule(
  initialStock: number,
  demandPerWindow: readonly number[],
  enabled = true,
): RewardSimulationResult {
  const totalWindows = Math.max(1, demandPerWindow.length);
  const baseQuotas = computeWindowQuotas(initialStock, totalWindows);
  let claimedSoFar = 0;
  let totalRejected = 0;
  const windows: RewardSimulationWindowResult[] = [];

  for (let windowIndex = 0; windowIndex < totalWindows; windowIndex += 1) {
    const requested = Math.max(0, Math.floor(demandPerWindow[windowIndex] ?? 0));
    const beforeStatus = calculateRewardWindowStatus({
      initialStock,
      totalWindows,
      currentWindowIndex: windowIndex,
      claimedBeforeWindow: claimedSoFar,
      claimedInCurrentWindow: 0,
      enabled,
    });
    const windowCap = beforeStatus.currentWindowRemaining;
    const issued = enabled ? Math.min(requested, windowCap) : 0;
    const rejected = requested - issued;
    claimedSoFar += issued;
    totalRejected += rejected;

    const afterStatus = calculateRewardWindowStatus({
      initialStock,
      totalWindows,
      currentWindowIndex: windowIndex,
      claimedBeforeWindow: claimedSoFar - issued,
      claimedInCurrentWindow: issued,
      enabled,
    });

    windows.push({
      windowIndex,
      baseQuota: baseQuotas[windowIndex] ?? 0,
      carryoverIn: beforeStatus.carryoverFromPrevious,
      windowCap,
      requested,
      issued,
      rejected,
      remainingStockAfter: afterStatus.remainingStock,
      endedUnavailable: afterStatus.availability === 'unavailable',
    });
  }

  return {
    windows,
    totalIssued: claimedSoFar,
    totalRejected,
    finalRemainingStock: Math.max(0, Math.floor(initialStock) - claimedSoFar),
  };
}
