import { THEME } from '@codeorxplode/ui';
import type { OfflineReadiness } from '../../offline/index.js';
import type { ConnectionState, RoundMode } from '../round/game-round.js';
import type { OfflinePreparation } from '../round/useRoundSource.js';

const CONNECTION_LABELS: Readonly<Record<ConnectionState, string>> = {
  online: 'Online',
  offline: 'Connection lost',
  syncing: 'Syncing',
};

const MODE_LABELS: Readonly<Record<Exclude<RoundMode, 'online'>, string>> = {
  offline: 'Offline round · result uploads automatically when back online',
  practice: 'Practice round · the result is not recorded',
};

const READINESS_LABELS: Readonly<Record<OfflineReadiness, string>> = {
  ready: 'Offline ready',
  installing: 'Offline preparing',
  'insecure-context': 'Offline needs HTTPS',
  unsupported: 'Offline not supported',
};

export interface ConnectionStatusProps {
  readonly mode: RoundMode;
  readonly connection: ConnectionState;
  readonly pendingCount: number;
  readonly preparation: OfflinePreparation | null;
}

export function ConnectionStatus({ mode, connection, pendingCount, preparation }: ConnectionStatusProps) {
  const online = mode === 'online';
  const color = !online ? THEME.warning : connection === 'offline' ? THEME.danger : connection === 'syncing' ? THEME.warning : THEME.success;
  const details = online
    ? [
      pendingCount > 0 ? `${pendingCount} ${pendingCount === 1 ? 'move' : 'moves'} waiting to sync` : null,
      preparation?.readiness ? READINESS_LABELS[preparation.readiness] : null,
      preparation?.ticket ? 'Offline ticket saved' : null,
    ].filter((detail): detail is string => detail !== null)
    : [];

  return (
    <p
      role="status"
      aria-label="Connection status"
      data-connection={online ? connection : mode}
      style={{ margin: 0, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, fontSize: 13, color: THEME.textMuted }}
    >
      <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: '50%', background: color, flex: 'none' }} />
      <strong style={{ color: THEME.text }}>{online ? CONNECTION_LABELS[connection] : MODE_LABELS[mode as Exclude<RoundMode, 'online'>]}</strong>
      {details.map((detail) => <span key={detail}>· {detail}</span>)}
    </p>
  );
}
