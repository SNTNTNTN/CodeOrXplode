import type { StateValue } from '@codeorxplode/game-engine';
import { moduleRegistry, type ModuleAttempt } from '../../modules/registry.js';
import { formatRemainingTime } from '../round/game-round.js';
import { formatModuleLabel } from '../../scene/scene-layout.js';

export interface ModuleOverlayProps {
  readonly moduleId: string;
  readonly publicState: StateValue | undefined;
  readonly solved: boolean;
  readonly lastAttempt: ModuleAttempt | undefined;
  readonly pending: boolean;
  readonly disabled: boolean;
  readonly hidden: boolean;
  readonly remainingMs?: number;
  readonly active?: boolean;
  readonly onAction: (payload: unknown) => void;
  readonly onBack: () => void;
}

export function ModuleOverlay({
  moduleId, publicState, solved, lastAttempt, pending, disabled, hidden, remainingMs, active = !hidden, onAction, onBack,
}: ModuleOverlayProps) {
  const registration = moduleRegistry[moduleId];
  const ModuleView = registration?.View;
  const label = registration?.label ?? formatModuleLabel(moduleId);

  return (
    <section
      className="game-module"
      aria-label={`${label} module`}
      hidden={hidden}
    >
      <header className="game-module-head">
        <h2 className="game-module-title">{label}</h2>
        {solved ? <span className="game-module-solved">✓ Solved</span> : null}
        {remainingMs !== undefined ? (
          <time className="game-module-timer" aria-label={`Time remaining ${formatRemainingTime(remainingMs)}`}>
            {formatRemainingTime(remainingMs)}
          </time>
        ) : null}
      </header>
      {ModuleView && publicState !== undefined ? (
        <ModuleView
          publicState={publicState}
          onAction={onAction}
          lastAttempt={lastAttempt}
          pending={pending}
          disabled={disabled}
          remainingMs={remainingMs}
          active={active}
        />
      ) : (
        <p role="alert" className="game-result-note" data-tone="danger">This module is not available on this device.</p>
      )}
      <button type="button" className="player-button player-button-secondary" onClick={onBack}>Back to device</button>
    </section>
  );
}
