import type { StateValue } from '@codeorxplode/game-engine';
import { ActionButton, THEME } from '@codeorxplode/ui';
import { moduleRegistry, type ModuleAttempt } from '../../modules/registry.js';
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
      className="cox-module-overlay"
      aria-label={`${label} module`}
      hidden={hidden}
      style={{ display: hidden ? 'none' : 'flex', flexDirection: 'column', gap: 12, padding: 12, borderRadius: 12, border: `1px solid ${THEME.border}`, background: THEME.surface }}
    >
      <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <h2 style={{ margin: 0, fontFamily: THEME.fontMono, fontSize: 18 }}>{label}</h2>
        {solved ? <span style={{ color: THEME.success, fontFamily: THEME.fontMono }}>✓ Solved</span> : null}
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
        <p role="alert" style={{ margin: 0 }}>This module is not available on this device.</p>
      )}
      <ActionButton variant="secondary" fullWidth onClick={onBack}>Back to device</ActionButton>
    </section>
  );
}
