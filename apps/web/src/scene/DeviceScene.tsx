import { BRAND_TOKENS } from '../theme/brand-tokens.js';
import { useMemo, useState, type KeyboardEvent } from 'react';
import type { FaceDecals } from './FaceDecal.js';
import { Device2DView } from './Device2DView.js';
import { DeviceCss3DView } from './DeviceCss3DView.js';
import { DEVICE_FACES, getFaceForKey, type DeviceFace } from './device-faces.js';
import { DEFAULT_TRANSITION_MS } from './face-navigation.js';
import { FaceNavigationControls } from './FaceNavigationControls.js';
import { detectWebGL, prefersReducedMotion, resolveRenderMode, type SceneRenderPreference } from './render-mode.js';
import type { DeviceRendererProps } from './renderer-types.js';
import { buildSceneLayout, type ModuleStatus, type ScenePlacement } from './scene-layout.js';
import { useFaceNavigation } from './useFaceNavigation.js';

export interface DeviceSceneProps {
  readonly placements: readonly ScenePlacement[];
  readonly statuses?: Readonly<Record<string, ModuleStatus>>;
  readonly moduleLabels?: Readonly<Record<string, string>>;
  readonly decals?: FaceDecals;
  readonly onSelectModule: (instanceId: string) => void;
  readonly onFaceChange?: (face: DeviceFace) => void;
  readonly disabled?: boolean;
  readonly renderMode?: SceneRenderPreference;
  readonly transitionMs?: number;
  readonly label?: string;
}

const NO_DECALS: FaceDecals = {};

export function DeviceScene({
  placements,
  statuses,
  moduleLabels,
  decals = NO_DECALS,
  onSelectModule,
  onFaceChange,
  disabled = false,
  renderMode = 'auto',
  transitionMs = DEFAULT_TRANSITION_MS,
  label = 'Device',
}: DeviceSceneProps) {
  const decalKey = DEVICE_FACES.filter((candidate) => decals[candidate] != null).join(',');
  const layout = useMemo(
    () => buildSceneLayout(placements, statuses, moduleLabels, decalKey ? decalKey.split(',') as DeviceFace[] : []),
    [placements, statuses, moduleLabels, decalKey],
  );
  const [webglSupported] = useState(() => detectWebGL());
  const [reducedMotion] = useState(() => prefersReducedMotion());
  const mode = resolveRenderMode(renderMode, webglSupported);
  const navigation = useFaceNavigation(layout.faces, mode === '3d' && !reducedMotion ? transitionMs : 0);
  const face = navigation.state.face;

  const handleSelectFace = (target: DeviceFace) => {
    if (!disabled && navigation.goToFace(target).outcome === 'started') {
      onFaceChange?.(target);
    }
  };

  const handleSelectModule = (instanceId: string) => {
    const selected = disabled ? null : navigation.selectModule(layout, instanceId);
    if (selected !== null) {
      onSelectModule(selected);
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (face === null || disabled) {
      return;
    }
    const target = getFaceForKey(layout.faces, face, event.key);
    if (target !== null) {
      event.preventDefault();
      handleSelectFace(target);
    }
  };

  const rendererProps: DeviceRendererProps = {
    layout,
    decals,
    face,
    orientation: navigation.orientation,
    transitioning: navigation.transitioning,
    disabled,
    onSelectFace: handleSelectFace,
    onSelectModule: handleSelectModule,
  };

  return (
    <section
      aria-label={label}
      aria-disabled={disabled || undefined}
      data-scene-mode={mode}
      onKeyDown={handleKeyDown}
      style={{ width: '100%', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 12, color: BRAND_TOKENS.text }}
    >
      {face === null ? (
        <p role="status" style={{ margin: 0, color: BRAND_TOKENS.textMuted }}>No modules are placed on this device.</p>
      ) : (
        <>
          {mode === '3d' ? <DeviceCss3DView {...rendererProps} /> : <Device2DView {...rendererProps} />}
          {mode === '2d' && renderMode === 'auto' ? (
            <p style={{ margin: 0, color: BRAND_TOKENS.textMuted, fontSize: 13, textAlign: 'center' }}>2D view: 3D graphics are not available on this device.</p>
          ) : null}
          <FaceNavigationControls layout={layout} face={face} disabled={disabled} onSelectFace={handleSelectFace} />
        </>
      )}
    </section>
  );
}
