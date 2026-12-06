import { useMemo } from 'react';
import { buildQrMatrix } from '../../spectator/qr-matrix.js';
import { buildAdminImportUrl } from '../round/offline-continuation.js';

const QUIET_ZONE = 4;

export interface OfflineResultQrProps {
  readonly code: string | null;
}

function buildPath(matrix: readonly (readonly boolean[])[]): string {
  return matrix
    .flatMap((row, y) => row.map((dark, x) => (dark ? `M${x + QUIET_ZONE} ${y + QUIET_ZONE}h1v1h-1z` : '')))
    .join('');
}

export function OfflineResultQr({ code }: OfflineResultQrProps) {
  const url = code ? buildAdminImportUrl(window.location.origin, code) : null;
  const qr = useMemo(() => {
    if (!url) return null;
    try {
      const matrix = buildQrMatrix(url);
      return { size: matrix.length + QUIET_ZONE * 2, path: buildPath(matrix) };
    } catch {
      return null;
    }
  }, [url]);

  return (
    <section className="offline-result-qr" aria-label="Offline result QR code">
      <p className="game-result-note" data-tone="warning">
        No internet connection. Show this QR code to the booth staff to record your result.
      </p>
      {qr ? (
        <svg
          role="img"
          aria-label="Result QR code for booth staff"
          viewBox={`0 0 ${qr.size} ${qr.size}`}
          shapeRendering="crispEdges"
          style={{ display: 'block', width: '100%', maxWidth: 320, margin: '0 auto', background: '#ffffff', borderRadius: 12 }}
        >
          <path d={qr.path} fill="#000000" />
        </svg>
      ) : (
        <p className="game-result-note">{code ? 'The QR code could not be drawn.' : 'Preparing the result code…'}</p>
      )}
      <p className="game-result-note">The result is also sent automatically as soon as the connection is back.</p>
      {code && !qr ? (
        <textarea readOnly value={url ?? code} rows={4} style={{ width: '100%' }} aria-label="Offline result code" />
      ) : null}
    </section>
  );
}
