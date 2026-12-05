import type { EventStats } from '../booth-contract';

export interface StatsStockMetric {
  readonly rewardId: string;
  readonly name: string;
  readonly initialStock: number;
  readonly remainingStock: number;
  readonly claimedCount: number;
  readonly remainingPercent: number;
}

export interface ComputedStatsMetrics {
  readonly solvedPercent: number;
  readonly failedPercent: number;
  readonly stockItems: readonly StatsStockMetric[];
}

export function formatCsvFilename(eventId: string): string {
  const sanitized = eventId
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `code-or-explode-${sanitized || 'event'}-stats.csv`;
}

export function buildStatsMetrics(stats: EventStats): ComputedStatsMetrics {
  const solvedPercent =
    stats.totalRounds > 0 ? Math.round((stats.solvedRounds / stats.totalRounds) * 100) : 0;
  const failedPercent = stats.totalRounds > 0 ? Math.max(0, 100 - solvedPercent) : 0;

  const stockItems: StatsStockMetric[] = stats.stockSummary.map((item) => {
    const claimedCount = Math.max(0, item.initialStock - item.remainingStock);
    const remainingPercent =
      item.initialStock > 0
        ? Math.max(0, Math.min(100, Math.round((item.remainingStock / item.initialStock) * 100)))
        : 0;
    return {
      rewardId: item.rewardId,
      name: item.name,
      initialStock: item.initialStock,
      remainingStock: item.remainingStock,
      claimedCount,
      remainingPercent,
    };
  });

  return {
    solvedPercent,
    failedPercent,
    stockItems,
  };
}

export function triggerCsvDownload(csv: string, filename: string): void {
  if (typeof document === 'undefined' || typeof URL === 'undefined' || !URL.createObjectURL) {
    return;
  }
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(objectUrl);
}
