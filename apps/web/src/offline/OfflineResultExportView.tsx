import { useState } from 'react';
import type { OfflineResultSyncStatus } from './offline-result-sync.js';
import type { OfflineResultExport } from './result-payload.js';

export interface OfflineResultExportViewProps {
  readonly result: OfflineResultExport;
  readonly syncStatus?: OfflineResultSyncStatus;
  readonly syncError?: string | null;
  readonly onRetrySync?: () => void;
}

function downloadPayload(result: OfflineResultExport): void {
  const url = URL.createObjectURL(new Blob([result.payload], { type: 'text/plain' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `codeorxplode-result-${result.sessionId}.txt`;
  link.click();
  URL.revokeObjectURL(url);
}

export function OfflineResultExportView({
  result,
  syncStatus = 'pending',
  syncError = null,
  onRetrySync,
}: OfflineResultExportViewProps) {
  const [copied, setCopied] = useState(false);

  const copyPayload = async () => {
    await navigator.clipboard?.writeText(result.payload);
    setCopied(true);
  };

  if (syncStatus === 'uploaded') {
    return (
      <section className="offline-result-export" aria-label="Offline result status">
        <p>Result uploaded to the booth server and queued for staff approval.</p>
      </section>
    );
  }

  return (
    <section className="offline-result-export" aria-label="Offline result sync">
      <p>
        {syncStatus === 'syncing'
          ? 'Connection detected. Uploading your offline result to the booth server…'
          : 'Saved on this phone. Your result will upload automatically when you are back online.'}
      </p>
      {syncError ? <p role="alert">{syncError}</p> : null}
      {onRetrySync ? (
        <button type="button" disabled={syncStatus === 'syncing'} onClick={onRetrySync}>
          {syncStatus === 'syncing' ? 'Syncing…' : 'Sync now'}
        </button>
      ) : null}
      <details>
        <summary>Manual backup</summary>
        <textarea readOnly value={result.payload} rows={4} style={{ width: '100%' }} aria-label="Offline result code" />
        <button type="button" onClick={() => void copyPayload()}>{copied ? 'Copied' : 'Copy result'}</button>
        <button type="button" onClick={() => downloadPayload(result)}>Download result</button>
      </details>
    </section>
  );
}
