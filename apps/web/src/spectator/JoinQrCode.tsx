import { useMemo } from 'react';
import { buildQrMatrix } from './qr-matrix';

export interface JoinQrCodeProps {
  readonly joinPath: string;
  readonly compact?: boolean;
  readonly variant?: 'default' | 'sidebar';
  readonly publicOrigin?: string;
}

function resolveOrigin(explicitOrigin?: string): string {
  const trimmedExplicit = explicitOrigin?.trim().replace(/\/+$/, '');
  if (trimmedExplicit) {
    return trimmedExplicit;
  }

  const envOrigin = (import.meta as { env?: Record<string, string | undefined> }).env?.VITE_PUBLIC_ORIGIN
    ?.trim()
    .replace(/\/+$/, '');
  if (envOrigin) {
    return envOrigin;
  }

  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin.replace(/\/+$/, '');
  }

  return '';
}

function formatShortDisplayUrl(fullUrl: string): string {
  return fullUrl.replace(/^https?:\/\//i, '').replace(/\/+$/, '');
}

export function JoinQrCode({
  joinPath,
  compact = false,
  variant = 'default',
  publicOrigin,
}: JoinQrCodeProps) {
  const normalizedPath = joinPath.startsWith('/') ? joinPath : `/${joinPath}`;

  const fullUrl = useMemo(() => {
    const origin = resolveOrigin(publicOrigin);
    return origin ? `${origin}${normalizedPath}` : normalizedPath;
  }, [normalizedPath, publicOrigin]);

  const shortUrl = useMemo(() => formatShortDisplayUrl(fullUrl), [fullUrl]);
  const matrix = useMemo(() => buildQrMatrix(fullUrl), [fullUrl]);
  const quietZone = variant === 'sidebar' ? 2 : 2;
  const viewSize = matrix.length + quietZone * 2;

  if (variant === 'sidebar') {
    return (
      <div className="spectator-qr-monolith">
        <div className="spectator-qr-monolith-code">
          <svg
            className="spectator-qr-svg"
            viewBox={`0 0 ${viewSize} ${viewSize}`}
            shapeRendering="crispEdges"
            role="img"
            aria-label={`Scan QR code to open ${shortUrl}`}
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
        <div className="spectator-qr-monolith-copy">
          <span className="spectator-qr-monolith-cta">SCAN TO DEFUSE NOW</span>
          <code className="spectator-qr-monolith-url">{shortUrl}</code>
        </div>
      </div>
    );
  }

  return (
    <div className={`spectator-qr-card ${compact ? 'spectator-qr-card-compact' : ''}`}>
      <div className="spectator-qr-frame">
        <svg
          className="spectator-qr-svg"
          viewBox={`0 0 ${viewSize} ${viewSize}`}
          shapeRendering="crispEdges"
          role="img"
          aria-label={`Scan QR code to open ${shortUrl}`}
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
        <span className="spectator-qr-label">Scan to defuse now</span>
        <span className="spectator-qr-sub">Open on your phone to play</span>
        <code className="spectator-qr-url">{shortUrl}</code>
      </div>
    </div>
  );
}
