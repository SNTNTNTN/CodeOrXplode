import { MIN_TOUCH_TARGET_PX } from '@codeorxplode/ui';
import { BRAND_TOKENS } from '../theme/brand-tokens.js';
import { FACE_LABELS, type DeviceFace } from './device-faces.js';
import type { ModuleStatus, SceneModule } from './scene-layout.js';

export const STATUS_LABELS: Readonly<Record<ModuleStatus, string>> = { unsolved: 'Unsolved', solved: 'Solved', strike: 'Strike' };

export const STATUS_COLORS: Readonly<Record<ModuleStatus, string>> = {
  unsolved: BRAND_TOKENS.warning,
  solved: BRAND_TOKENS.success,
  strike: BRAND_TOKENS.danger,
};

export interface FaceModuleGridProps {
  readonly face: DeviceFace;
  readonly modules: readonly SceneModule[];
  readonly slotCount: number;
  readonly columns: number;
  readonly interactive: boolean;
  readonly onSelectModule: (instanceId: string) => void;
}

export function StatusLed({ status }: { readonly status: ModuleStatus }) {
  return (
    <span
      aria-hidden="true"
      style={{
        display: 'inline-block',
        width: 12,
        height: 12,
        borderRadius: '50%',
        flex: 'none',
        background: STATUS_COLORS[status],
        boxShadow: `0 0 8px ${STATUS_COLORS[status]}`,
      }}
    />
  );
}

export function FaceModuleGrid({ face, modules, slotCount, columns, interactive, onSelectModule }: FaceModuleGridProps) {
  const rows = Math.ceil(slotCount / columns);
  const occupied = new Set(modules.map((module) => module.slot));
  const emptySlots = Array.from({ length: slotCount }, (_, slot) => slot).filter((slot) => !occupied.has(slot));

  return (
    <div
      role="group"
      aria-label={`${FACE_LABELS[face]} face modules`}
      style={{
        display: 'grid',
        gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
        gridTemplateRows: `repeat(${rows}, minmax(${MIN_TOUCH_TARGET_PX}px, 1fr))`,
        gap: 8,
        width: '100%',
        height: '100%',
        minWidth: 0,
      }}
    >
      {modules.map((module) => (
        <button
          key={module.instanceId}
          type="button"
          data-instance-id={module.instanceId}
          data-status={module.status}
          disabled={!interactive}
          aria-label={`${module.label}, ${STATUS_LABELS[module.status]}`}
          onClick={() => onSelectModule(module.instanceId)}
          style={{
            gridRow: module.row + 1,
            gridColumn: module.column + 1,
            minWidth: MIN_TOUCH_TARGET_PX,
            minHeight: MIN_TOUCH_TARGET_PX,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
            padding: 4,
            borderRadius: 4,
            border: `1px solid ${module.status === 'strike' ? BRAND_TOKENS.danger : BRAND_TOKENS.border}`,
            background: BRAND_TOKENS.surfaceRaised,
            color: BRAND_TOKENS.text,
            fontFamily: BRAND_TOKENS.fontSans,
            fontSize: 12,
            lineHeight: 1.2,
            textAlign: 'center',
            overflowWrap: 'break-word',
            minInlineSize: 0,
            cursor: interactive ? 'pointer' : 'default',
          }}
        >
          <StatusLed status={module.status} />
          <span style={{ fontWeight: 700 }}>{module.label}</span>
          <span style={{ color: BRAND_TOKENS.textMuted, fontSize: 11 }}>{STATUS_LABELS[module.status]}</span>
        </button>
      ))}
      {emptySlots.map((slot) => (
        <div
          key={`empty-${slot}`}
          aria-hidden="true"
          style={{
            gridRow: Math.floor(slot / columns) + 1,
            gridColumn: (slot % columns) + 1,
            borderRadius: 4,
            border: `1px dashed ${BRAND_TOKENS.border}`,
            opacity: 0.5,
          }}
        />
      ))}
    </div>
  );
}
