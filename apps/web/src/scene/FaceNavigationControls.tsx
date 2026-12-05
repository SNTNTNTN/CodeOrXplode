import { MIN_TOUCH_TARGET_PX, THEME } from '@codeorxplode/ui';
import { FACE_LABELS, getAdjacentFace, type DeviceFace } from './device-faces.js';
import { countSolved, type SceneLayout } from './scene-layout.js';

export interface FaceNavigationControlsProps {
  readonly layout: SceneLayout;
  readonly face: DeviceFace | null;
  readonly disabled: boolean;
  readonly onSelectFace: (face: DeviceFace) => void;
}

const buttonBase = {
  minWidth: MIN_TOUCH_TARGET_PX,
  minHeight: MIN_TOUCH_TARGET_PX,
  borderRadius: 8,
  border: `1px solid ${THEME.border}`,
  background: THEME.surface,
  color: THEME.text,
  fontWeight: 600,
  cursor: 'pointer',
} as const;

export function FaceNavigationControls({ layout, face, disabled, onSelectFace }: FaceNavigationControlsProps) {
  const previous = face === null ? null : getAdjacentFace(layout.faces, face, -1);
  const next = face === null ? null : getAdjacentFace(layout.faces, face, 1);
  const canStep = !disabled && layout.faces.length > 1;

  return (
    <nav
      aria-label="Device faces"
      style={{ display: 'grid', gridTemplateColumns: `${MIN_TOUCH_TARGET_PX}px minmax(0, 1fr) ${MIN_TOUCH_TARGET_PX}px`, gap: 8, alignItems: 'center', width: '100%' }}
    >
      <button
        type="button"
        aria-label={previous ? `Previous face: ${FACE_LABELS[previous]}` : 'Previous face'}
        disabled={!canStep || previous === null}
        onClick={() => previous && onSelectFace(previous)}
        style={{ ...buttonBase, fontSize: 20 }}
      >
        ‹
      </button>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 6, minWidth: 0 }}>
        {layout.faces.map((candidate) => {
          const modules = layout.modulesByFace[candidate];
          const selected = candidate === face;
          return (
            <button
              key={candidate}
              type="button"
              data-face={candidate}
              aria-pressed={selected}
              aria-label={modules.length > 0 ? `${FACE_LABELS[candidate]} face, ${countSolved(modules)} of ${modules.length} solved` : `${FACE_LABELS[candidate]} face`}
              disabled={disabled}
              onClick={() => onSelectFace(candidate)}
              style={{
                ...buttonBase,
                padding: '4px 10px',
                fontSize: 14,
                border: `${selected ? 2 : 1}px solid ${selected ? THEME.accent : THEME.border}`,
                background: selected ? THEME.surfaceRaised : THEME.surface,
              }}
            >
              {FACE_LABELS[candidate]}
              {modules.length > 0 ? (
                <span style={{ marginLeft: 6, fontFamily: THEME.fontMono, color: THEME.textMuted }}>
                  {countSolved(modules)}/{modules.length}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
      <button
        type="button"
        aria-label={next ? `Next face: ${FACE_LABELS[next]}` : 'Next face'}
        disabled={!canStep || next === null}
        onClick={() => next && onSelectFace(next)}
        style={{ ...buttonBase, fontSize: 20 }}
      >
        ›
      </button>
    </nav>
  );
}
