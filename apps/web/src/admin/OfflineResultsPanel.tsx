import { useState, type FormEvent } from 'react';
import type { OfflineResultImport, OfflineResultStatus } from './booth-contract';
import { formatDurationMs } from './format-ms';

type OfflineFilter = 'all' | OfflineResultStatus;

const FILTERS: readonly OfflineFilter[] = ['all', 'pending', 'approved', 'rejected', 'duplicate'];

export interface OfflineResultsPanelProps {
  readonly entries: readonly OfflineResultImport[];
  readonly onImportPayload: (rawPayload: string) => Promise<OfflineResultImport>;
  readonly onApprove: (importId: string) => Promise<void>;
  readonly onReject: (importId: string, reason: string) => Promise<void>;
}

export function OfflineResultsPanel({
  entries,
  onImportPayload,
  onApprove,
  onReject,
}: OfflineResultsPanelProps) {
  const [rawPayload, setRawPayload] = useState('');
  const [importing, setImporting] = useState(false);
  const [importFeedback, setImportFeedback] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [filter, setFilter] = useState<OfflineFilter>('all');
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('Timing verification failed');

  const pendingCount = entries.filter((entry) => entry.status === 'pending').length;
  const filteredEntries =
    filter === 'all' ? entries : entries.filter((entry) => entry.status === filter);

  async function handleImportSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!rawPayload.trim()) {
      setImportError('Paste a serialized offline result JSON payload first');
      return;
    }

    try {
      setImporting(true);
      setImportError(null);
      setImportFeedback(null);
      const result = await onImportPayload(rawPayload.trim());
      setRawPayload('');
      setImportFeedback(
        `Imported ${result.sessionId} (${result.playerName}) as ${result.status.toUpperCase()}`,
      );
    } catch (error) {
      setImportError(error instanceof Error ? error.message : 'Failed to import offline payload');
    } finally {
      setImporting(false);
    }
  }

  async function handleConfirmReject(importId: string) {
    const cleanReason = rejectReason.trim() || 'Rejected during admin review';
    setRejectingId(null);
    await onReject(importId, cleanReason);
  }

  return (
    <div className="booth-stack">
      <section className="booth-section">
        <div className="booth-section-header">
          <div>
            <h2>Offline Review Queue</h2>
            <span className="booth-muted">
              Offline rounds upload automatically when players reconnect and appear here for deterministic validation and approval
            </span>
          </div>
          <div className="booth-inline-actions">
            <span className="booth-pill">{pendingCount} pending review</span>
            <div className="booth-segmented" role="group" aria-label="Offline status filter">
              {FILTERS.map((status) => (
                <button
                  key={status}
                  type="button"
                  className={`booth-seg-btn ${filter === status ? 'booth-seg-btn-active' : ''}`}
                  onClick={() => setFilter(status)}
                >
                  {status}
                </button>
              ))}
            </div>
          </div>
        </div>

        {filteredEntries.length === 0 ? (
          <p className="booth-muted">No offline submissions match the current filter.</p>
        ) : (
          <div className="booth-table-wrap">
            <table className="booth-table">
              <thead>
                <tr>
                  <th>Session</th>
                  <th>Player</th>
                  <th>Difficulty</th>
                  <th>Claimed Score</th>
                  <th>Replay</th>
                  <th>Status</th>
                  <th>Review</th>
                </tr>
              </thead>
              <tbody>
                {filteredEntries.map((entry) => (
                  <tr key={entry.importId}>
                    <td>
                      <code>{entry.sessionId}</code>
                    </td>
                    <td>{entry.playerName}</td>
                    <td>{entry.difficulty}</td>
                    <td className="booth-mono">{formatDurationMs(entry.claimedScoreMs)}</td>
                    <td>
                      <span
                        className={`booth-status ${
                          entry.replayedValid ? 'booth-status-approved' : 'booth-status-rejected'
                        }`}
                      >
                        {entry.replayedValid ? 'Valid' : 'Invalid'}
                      </span>
                      {entry.validationErrors.length > 0 ? (
                        <div className="booth-field-error">{entry.validationErrors.join(', ')}</div>
                      ) : null}
                    </td>
                    <td>
                      <span className={`booth-status booth-status-${entry.status}`}>{entry.status}</span>
                    </td>
                    <td>
                      {entry.status === 'pending' ? (
                        rejectingId === entry.importId ? (
                          <div className="booth-inline-form">
                            <input
                              type="text"
                              className="booth-input"
                              aria-label="Rejection reason"
                              value={rejectReason}
                              onChange={(event) => setRejectReason(event.target.value)}
                            />
                            <button
                              type="button"
                              className="booth-btn booth-btn-danger"
                              onClick={() => void handleConfirmReject(entry.importId)}
                            >
                              Confirm Reject
                            </button>
                            <button
                              type="button"
                              className="booth-btn"
                              onClick={() => setRejectingId(null)}
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <div className="booth-inline-actions">
                            <button
                              type="button"
                              className="booth-btn booth-btn-primary"
                              onClick={() => void onApprove(entry.importId)}
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              className="booth-btn booth-btn-danger"
                              onClick={() => setRejectingId(entry.importId)}
                            >
                              Reject
                            </button>
                          </div>
                        )
                      ) : (
                        <span className="booth-muted">{entry.reason ?? 'Reviewed'}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="booth-section">
        <details>
          <summary>Manual Fallback Import</summary>
          <p className="booth-muted">
            Paste a backup offline result payload if a player device could not reconnect automatically.
          </p>
          {importError ? (
            <div className="booth-error" role="alert">
              {importError}
            </div>
          ) : null}
          {importFeedback ? <div className="booth-success">{importFeedback}</div> : null}
          <form className="booth-form" onSubmit={handleImportSubmit}>
            <label className="booth-field">
              <span>Serialized Offline Result Payload</span>
              <textarea
                className="booth-input booth-textarea"
                rows={3}
                placeholder='["cxr",1,"session-id","token","0.1.0",...]'
                value={rawPayload}
                onChange={(event) => {
                  setRawPayload(event.target.value);
                  setImportError(null);
                }}
                disabled={importing}
              />
            </label>
            <div className="booth-actions">
              <button type="submit" className="booth-btn booth-btn-primary" disabled={importing}>
                {importing ? 'Importing...' : 'Import Payload'}
              </button>
            </div>
          </form>
        </details>
      </section>
    </div>
  );
}
