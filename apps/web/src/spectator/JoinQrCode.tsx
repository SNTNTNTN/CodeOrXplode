import { useMemo } from 'react';
import { buildQrMatrix } from './qr-matrix';

export interface JoinQrCodeProps {
  readonly joinPath: string;
  readonly compact?: boolean;
}

export function JoinQrCode({ joinPath, compact = false }: JoinQrCodeProps) {
  const fullUrl = useMemo(() => {
    if (typeof window !== 'undefined' && window.location?.origin) {
      return `${window.location.origin}${joinPath}`;
    }
    return joinPath;
  }, [joinPath]);

  const matrix = useMemo(() => buildQrMatrix(fullUrl), [fullUrl]);
  const quietZone = 2;
  const viewSize = matrix.length + quietZone * 2;

  return (
    <div className={`spectator-qr-card ${compact ? 'spectator-qr-card-compact' : ''}`}>
      <div className="spectator-qr-frame">
        <svg
          className="spectator-qr-svg"
          viewBox={`0 0 ${viewSize} ${viewSize}`}
          role="img"
          aria-label={`Scan QR code to open ${joinPath}`}
        >
          <rect width={viewSize} height={viewSize} fill="#ffffff" />
          {matrix.map((row, rowIndex) =>
            row.map((dark, colIndex) =>
              dark ? (
                <rect
                  key={`${rowIndex}-${colIndex}`}
                  x={colIndex + quietZone}
                  y={rowIndex + quietZone}
                  width={1}
                  height={1}
                  fill="#000000"
                />
              ) : null,
            ),
          )}
        </svg>
      </div>
      <div className="spectator-qr-caption">
        <span className="spectator-qr-label">Scan to play</span>
        <span className="spectator-qr-sub">Open on your phone to start a Solo round</span>
        <code className="spectator-qr-url">{fullUrl}</code>
      </div>
    </div>
  );
}
