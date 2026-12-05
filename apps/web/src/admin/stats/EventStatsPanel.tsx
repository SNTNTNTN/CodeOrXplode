import { useState } from 'react';
import type { EventStats } from '../booth-contract';
import { formatDurationMs } from '../format-ms';
import { buildStatsMetrics, formatCsvFilename, triggerCsvDownload } from './csv-download';

export interface EventStatsPanelProps {
  readonly stats: EventStats | null;
  readonly onExportCsv: () => Promise<string>;
}

export function EventStatsPanel({ stats, onExportCsv }: EventStatsPanelProps) {
  const [exporting, setExporting] = useState(false);
  const [exportMessage, setExportMessage] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  if (!stats) {
    return (
      <section className="booth-section">
        <p className="booth-muted">Loading event statistics...</p>
      </section>
    );
  }

  const metrics = buildStatsMetrics(stats);

  async function handleExportClick() {
    if (!stats) {
      return;
    }
    try {
      setExporting(true);
      setExportError(null);
      setExportMessage(null);
      const csv = await onExportCsv();
      const filename = formatCsvFilename(stats.eventId);
      triggerCsvDownload(csv, filename);
      const rowCount = Math.max(0, csv.split('\n').length - 1);
      setExportMessage(`Exported ${rowCount} rows to ${filename}`);
    } catch (error) {
      setExportError(error instanceof Error ? error.message : 'Failed to export CSV');
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="booth-stack">
      <section className="booth-section">
        <div className="booth-section-header">
          <div>
            <h2>Event Statistics</h2>
            <span className="booth-muted">Recorded completions, solve ratio, and participant turnover</span>
          </div>
          <button
            type="button"
            className="booth-btn booth-btn-primary"
            disabled={exporting}
            onClick={() => void handleExportClick()}
          >
            {exporting ? 'Exporting...' : 'Export CSV'}
          </button>
        </div>

        {exportError ? (
          <div className="booth-error" role="alert">
            {exportError}
          </div>
        ) : null}
        {exportMessage ? <div className="booth-success">{exportMessage}</div> : null}

        <dl className="booth-kpi-grid">
          <div className="booth-kpi-card">
            <dt>Total Rounds</dt>
            <dd>{stats.totalRounds}</dd>
          </div>
          <div className="booth-kpi-card">
            <dt>Defused</dt>
            <dd className="booth-kpi-positive">{stats.solvedRounds}</dd>
          </div>
          <div className="booth-kpi-card">
            <dt>Exploded</dt>
            <dd className="booth-kpi-negative">{stats.failedRounds}</dd>
          </div>
          <div className="booth-kpi-card">
            <dt>Success Rate</dt>
            <dd>{metrics.solvedPercent}%</dd>
          </div>
          <div className="booth-kpi-card">
            <dt>Avg Completion</dt>
            <dd>{stats.averageCompletionMs !== null ? formatDurationMs(stats.averageCompletionMs) : '—'}</dd>
          </div>
          <div className="booth-kpi-card">
            <dt>Unique Players</dt>
            <dd>{stats.uniqueParticipants}</dd>
          </div>
          <div className="booth-kpi-card">
            <dt>Repeat Plays</dt>
            <dd>{stats.repeatPlays}</dd>
          </div>
        </dl>

        <div className="booth-outcome-breakdown">
          <div className="booth-outcome-labels">
            <span>Defused ({metrics.solvedPercent}%)</span>
            <span>Exploded ({metrics.failedPercent}%)</span>
          </div>
          <div className="booth-progress-track" aria-label="Defused versus exploded split">
            <div className="booth-progress-solved" style={{ width: `${metrics.solvedPercent}%` }} />
            <div className="booth-progress-failed" style={{ width: `${metrics.failedPercent}%` }} />
          </div>
        </div>
      </section>

      <section className="booth-section">
        <h2>Reward Stock Utilization</h2>
        {metrics.stockItems.length === 0 ? (
          <p className="booth-muted">No physical rewards configured for this event.</p>
        ) : (
          <div className="booth-stock-list">
            {metrics.stockItems.map((item) => (
              <div key={item.rewardId} className="booth-stock-row">
                <div className="booth-stock-head">
                  <strong>{item.name}</strong>
                  <span className="booth-mono">
                    {item.remainingStock} / {item.initialStock} remaining ({item.claimedCount} claimed)
                  </span>
                </div>
                <div className="booth-progress-track">
                  <div className="booth-progress-stock" style={{ width: `${item.remainingPercent}%` }} />
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
