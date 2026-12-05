import { useMemo, useState } from 'react';
import type { OfflineResultExport } from './result-payload.js';
import { buildResultQrMatrix, qrMatrixToPath } from './result-qr.js';

export interface OfflineResultExportViewProps {
  readonly result: OfflineResultExport;
}

function downloadPayload(result: OfflineResultExport): void {
  const url = URL.createObjectURL(new Blob([result.payload], { type: 'text/plain' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `codeorxplode-result-${result.sessionId}.txt`;
  link.click();
  URL.revokeObjectURL(url);
}

export function OfflineResultExportView({ result }: OfflineResultExportViewProps) {
  const [copied, setCopied] = useState(false);
  const matrix = useMemo(() => (result.transport === 'qr' ? buildResultQrMatrix(result.payload) : null), [result]);

  const copyPayload = async () => {
    await navigator.clipboard?.writeText(result.payload);
    setCopied(true);
  };

  return (
    <section className="offline-result-export" aria-label="Offline result">
      <p>Show this to the booth staff to submit your result. It stays saved on this phone until it is confirmed.</p>
      {matrix ? (
        <svg
          role="img"
          aria-label="Offline result QR code"
          viewBox={`0 0 ${matrix.length} ${matrix.length}`}
          shapeRendering="crispEdges"
          style={{ width: '100%', maxWidth: 360, background: '#fff' }}
        >
          <path d={qrMatrixToPath(matrix)} fill="#000" />
        </svg>
      ) : (
        <p>This result is too large for a QR code. Copy it or download it and give it to the booth staff.</p>
      )}
      <textarea readOnly value={result.payload} rows={4} style={{ width: '100%' }} aria-label="Offline result code" />
      <button type="button" onClick={() => void copyPayload()}>{copied ? 'Copied' : 'Copy result'}</button>
      <button type="button" onClick={() => downloadPayload(result)}>Download result</button>
    </section>
  );
}
