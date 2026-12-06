import { MIN_TOUCH_TARGET_PX } from '@codeorxplode/ui';
import { BRAND_TOKENS } from '../theme/brand-tokens.js';
import { FACE_LABELS, getAdjacentFace, type DeviceFace } from './device-faces.js';
import type { SceneLayout } from './scene-layout.js';

export interface FaceNavigationControlsProps {
  readonly layout: SceneLayout;
  readonly face: DeviceFace | null;
  readonly disabled: boolean;
  readonly onSelectFace: (face: DeviceFace) => void;
}

const buttonBase = {
  minWidth: MIN_TOUCH_TARGET_PX,
  minHeight: MIN_TOUCH_TARGET_PX,
  borderRadius: 4,
  border: `1px solid ${BRAND_TOKENS.border}`,
  background: BRAND_TOKENS.surface,
  color: BRAND_TOKENS.text,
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
      style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, width: '100%' }}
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
