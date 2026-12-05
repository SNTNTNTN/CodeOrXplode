import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { EventStatsPanel } from './EventStatsPanel';
import { buildStatsMetrics, formatCsvFilename } from './csv-download';

describe('csv-download helpers', () => {
  it('sanitizes event IDs into valid CSV filenames', () => {
    expect(formatCsvFilename('evt-hackathon-2026')).toBe('code-or-explode-evt-hackathon-2026-stats.csv');
    expect(formatCsvFilename('Day 2 / Finals!')).toBe('code-or-explode-day-2-finals-stats.csv');
    expect(formatCsvFilename('   ')).toBe('code-or-explode-event-stats.csv');
  });

  it('computes outcome percentages and stock utilization', () => {
    const metrics = buildStatsMetrics({
      eventId: 'evt-1',
      totalRounds: 4,
      solvedRounds: 3,
      failedRounds: 1,
      successRate: 0.75,
      averageCompletionMs: 89_600,
      uniqueParticipants: 3,
      repeatPlays: 1,
      stockSummary: [
        { rewardId: 'rew-kodee', name: 'Kodee Plush', initialStock: 10, remainingStock: 6 },
      ],
    });

    expect(metrics.solvedPercent).toBe(75);
    expect(metrics.failedPercent).toBe(25);
    expect(metrics.stockItems).toEqual([
      {
        rewardId: 'rew-kodee',
        name: 'Kodee Plush',
        initialStock: 10,
        remainingStock: 6,
        claimedCount: 4,
        remainingPercent: 60,
      },
    ]);
  });
});

describe('EventStatsPanel', () => {
  it('renders loading state when stats are not loaded yet', () => {
    const html = renderToStaticMarkup(
      <EventStatsPanel stats={null} onExportCsv={async () => ''} />,
    );
    expect(html).toContain('Loading event statistics...');
  });

  it('renders KPI cards, outcome split, reward stock bars, and CSV export action', () => {
    const html = renderToStaticMarkup(
      <EventStatsPanel
        stats={{
          eventId: 'evt-hackathon-2026',
          totalRounds: 4,
          solvedRounds: 3,
          failedRounds: 1,
          successRate: 0.75,
          averageCompletionMs: 89_667,
          uniqueParticipants: 3,
          repeatPlays: 1,
          stockSummary: [
            { rewardId: 'rew-kodee', name: 'Kodee Plush', initialStock: 12, remainingStock: 11 },
          ],
        }}
        onExportCsv={async () => 'sessionId\n'}
      />,
    );

    expect(html).toContain('Event Statistics');
    expect(html).toContain('Export CSV');
    expect(html).toContain('75%');
    expect(html).toContain('Defused (75%)');
    expect(html).toContain('Exploded (25%)');
    expect(html).toContain('Kodee Plush');
    expect(html).toContain('11 / 12 remaining (1 claimed)');
  });
});
