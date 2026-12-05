import type { RewardPolicy } from '../events/index.js';

export function computeWindowQuotas(initialStock: number, totalWindows: number): number[] {
  const stock = Math.max(0, Math.floor(initialStock));
  const windows = Math.max(1, Math.floor(totalWindows));
  const base = Math.floor(stock / windows);
  const remainder = stock % windows;
  return Array.from({ length: windows }, (_, index) => base + (index < remainder ? 1 : 0));
}

export function windowDurationMs(policy: RewardPolicy): number {
  return Math.max(1, Math.floor(policy.eventDurationMs / policy.totalWindows));
}

export function currentWindowIndex(policy: RewardPolicy, nowMs: number): number {
  const index = Math.floor((nowMs - policy.eventStartAtMs) / windowDurationMs(policy));
  return Math.max(0, Math.min(policy.totalWindows - 1, index));
}

export interface WindowAvailabilityInput {
  readonly initialStock: number;
  readonly totalWindows: number;
  readonly windowIndex: number;
  readonly issuedBeforeWindow: number;
  readonly issuedTotal: number;
  readonly enabled: boolean;
}

export interface WindowAvailability {
  readonly currentWindowQuota: number;
  readonly carryoverFromPrevious: number;
  readonly currentWindowRemaining: number;
  readonly remainingStock: number;
  readonly available: boolean;
}

export function windowAvailability(input: WindowAvailabilityInput): WindowAvailability {
  const quotas = computeWindowQuotas(input.initialStock, input.totalWindows);
  const releasedBefore = quotas.slice(0, input.windowIndex).reduce((sum, quota) => sum + quota, 0);
  const currentWindowQuota = quotas[input.windowIndex] ?? 0;
  const remainingStock = Math.max(0, input.initialStock - input.issuedTotal);
  const currentWindowRemaining = Math.max(
    0,
    Math.min(remainingStock, releasedBefore + currentWindowQuota - input.issuedTotal),
  );
  return {
    currentWindowQuota,
    carryoverFromPrevious: Math.max(0, releasedBefore - input.issuedBeforeWindow),
    currentWindowRemaining,
    remainingStock,
    available: input.enabled && currentWindowRemaining > 0,
  };
}
