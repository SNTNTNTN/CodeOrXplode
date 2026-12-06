import { THEME } from '@codeorxplode/ui';
import type { CSSProperties } from 'react';
import { DEVICE_FACES, FACE_LABELS, FACE_ORIENTATIONS, type DeviceFace } from './device-faces.js';
import { FaceDecal } from './FaceDecal.js';
import { FaceModuleGrid, StatusLed } from './FaceModuleGrid.js';
import { conjugateQuaternion, toCssMatrix3d } from './quaternion.js';
import type { DeviceRendererProps } from './renderer-types.js';
import { countSolved } from './scene-layout.js';

export const CAMERA_TILT_CSS = 'rotateX(-12deg) rotateY(-18deg)';
export const DEVICE_SIZE_CSS = 'min(60vw, 260px)';
const CAMERA_PERSPECTIVE_PX = 900;

export function getFacePlacementTransform(face: DeviceFace): string {
  return `${toCssMatrix3d(conjugateQuaternion(FACE_ORIENTATIONS[face]))} translateZ(calc(var(--cox-device-size) / 2))`;
}

const faceBaseStyle: CSSProperties = {
  position: 'absolute',
  inset: 0,
  boxSizing: 'border-box',
  padding: 10,
  borderRadius: 10,
  border: `2px solid ${THEME.border}`,
  background: THEME.surface,
  backfaceVisibility: 'hidden',
  WebkitBackfaceVisibility: 'hidden',
  pointerEvents: 'auto',
};

export function DeviceCss3DView({ layout, decals, face, orientation, transitioning, disabled, onSelectFace, onSelectModule }: DeviceRendererProps) {
  if (face === null) {
    return null;
  }

  return (
    <div
      data-render-mode="3d"
      style={{
        width: '100%',
        display: 'flex',
        justifyContent: 'center',
        padding: 'calc(var(--cox-device-size) * 0.22) 0',
        ['--cox-device-size' as string]: DEVICE_SIZE_CSS,
        overflow: 'hidden',
        perspective: `${CAMERA_PERSPECTIVE_PX}px`,
        touchAction: 'manipulation',
      } as CSSProperties}
    >
      <div
        data-testid="device-camera"
        style={{
          position: 'relative',
          width: 'var(--cox-device-size)',
          height: 'var(--cox-device-size)',
          transformStyle: 'preserve-3d',
          transform: CAMERA_TILT_CSS,
          pointerEvents: 'none',
        }}
      >
        <div
          data-testid="device-body"
          data-face={face}
          style={{ position: 'absolute', inset: 0, transformStyle: 'preserve-3d', transform: toCssMatrix3d(orientation), pointerEvents: 'none' }}
        >
          {DEVICE_FACES.map((candidate) => {
            const placement = getFacePlacementTransform(candidate);
            const modules = layout.modulesByFace[candidate];
            if (candidate === face) {
              return (
                <div key={candidate} data-device-face={candidate} style={{ ...faceBaseStyle, transform: placement, borderColor: THEME.accent }}>
                  {decals[candidate] ? <FaceDecal face={candidate}>{decals[candidate]}</FaceDecal> : (
                    <FaceModuleGrid
                      face={candidate}
                      modules={modules}
                      slotCount={layout.slotCount}
                      columns={layout.columns}
                      interactive={!disabled && !transitioning}
                      onSelectModule={onSelectModule}
                    />
                  )}
                </div>
              );
            }
            if (layout.faces.includes(candidate)) {
              return (
                <button
                  key={candidate}
                  type="button"
                  data-device-face={candidate}
                  aria-label={`Turn to ${FACE_LABELS[candidate]} face`}
                  disabled={disabled || transitioning}
                  onClick={() => onSelectFace(candidate)}
                  style={{
                    ...faceBaseStyle,
                    transform: placement,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 8,
                    color: THEME.text,
                    fontFamily: THEME.fontMono,
                    cursor: 'pointer',
                  }}
                >
                  <span style={{ fontWeight: 700 }}>{FACE_LABELS[candidate]}</span>
                  {modules.length > 0 ? (
                    <>
                      <span style={{ display: 'flex', gap: 6 }}>
                        {modules.map((module) => <StatusLed key={module.instanceId} status={module.status} />)}
                      </span>
                      <span style={{ color: THEME.textMuted, fontSize: 12 }}>{countSolved(modules)}/{modules.length}</span>
                    </>
                  ) : <span style={{ display: 'flex', justifyContent: 'center', width: '100%', transform: 'scale(0.75)', pointerEvents: 'none' }}>{decals[candidate]}</span>}
                </button>
              );
            }
            return (
              <div
                key={candidate}
                aria-hidden="true"
                data-device-face={candidate}
                style={{ ...faceBaseStyle, transform: placement, background: THEME.background }}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
}
