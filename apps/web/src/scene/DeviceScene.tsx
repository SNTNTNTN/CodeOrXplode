import type { Product } from '../../../../packages/game-engine/modules/whack-an-ide/rules.js';
import { BRAND_TOKENS } from '../theme/brand-tokens.js';
import { useMemo, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react';
import type { FaceDecals } from './FaceDecal.js';
import { Device2DView } from './Device2DView.js';
import { DEVICE_FACES, getFaceForKey, type DeviceFace } from './device-faces.js';
import { DEFAULT_TRANSITION_MS } from './face-navigation.js';
import { FaceNavigationControls } from './FaceNavigationControls.js';
import { GameBombView } from './game-bomb/GameBombView.js';
import type { GameBombMode } from './game-bomb/bomb-base-textures.js';
import { detectWebGL, prefersReducedMotion, resolveRenderMode, type SceneRenderPreference } from './render-mode.js';
import type { DeviceRendererProps } from './renderer-types.js';
import { buildSceneLayout, type ModuleStatus, type ScenePlacement } from './scene-layout.js';
import { useFaceNavigation } from './useFaceNavigation.js';

export interface DeviceSceneProps {
  readonly placements: readonly ScenePlacement[];
  readonly statuses?: Readonly<Record<string, ModuleStatus>>;
  readonly moduleLabels?: Readonly<Record<string, string>>;
  readonly publicStates?: Readonly<Record<string, unknown>>;
  readonly timerText?: string;
  readonly strikes?: number;
  readonly maxStrikes?: number;
  readonly bombMode?: GameBombMode;
  readonly serial?: string;
  readonly stickerProduct?: Product;
  readonly decals?: FaceDecals;
  readonly onSelectModule: (instanceId: string) => void;
  readonly onFaceChange?: (face: DeviceFace) => void;
  readonly disabled?: boolean;
  readonly renderMode?: SceneRenderPreference;
  readonly transitionMs?: number;
  readonly label?: string;
}

const NO_DECALS: FaceDecals = {};
const SWIPE_THRESHOLD_PX = 32;

interface SwipeStart {
  readonly pointerId: number;
  readonly x: number;
  readonly y: number;
}

function getSwipeKey(deltaX: number, deltaY: number): string | null {
  if (Math.max(Math.abs(deltaX), Math.abs(deltaY)) < SWIPE_THRESHOLD_PX) {
    return null;
  }
  if (Math.abs(deltaX) >= Math.abs(deltaY)) {
    return deltaX < 0 ? 'ArrowRight' : 'ArrowLeft';
  }
  return deltaY < 0 ? 'ArrowDown' : 'ArrowUp';
}

export function DeviceScene({
  placements,
  statuses,
  moduleLabels,
  publicStates,
  timerText,
  strikes,
  maxStrikes,
  bombMode,
  serial,
  stickerProduct,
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
  const [webgl2Unavailable, setWebgl2Unavailable] = useState(false);
  const [reducedMotion] = useState(() => prefersReducedMotion());
  const mode = resolveRenderMode(renderMode, webglSupported);
  const effectiveMode = mode === '3d' && webgl2Unavailable ? '2d' : mode;
  const navigation = useFaceNavigation(layout.faces, effectiveMode === '3d' && !reducedMotion ? transitionMs : 0);
  const face = navigation.state.face;
  const swipeStartRef = useRef<SwipeStart | null>(null);
  const suppressClickRef = useRef(false);

  const handleSelectFace = (target: DeviceFace) => {
    if (!disabled && navigation.goToFace(target).outcome === 'started') {
      onFaceChange?.(target);
    }
  };

  const handleSelectModule = (instanceId: string) => {
    if (disabled) {
      return;
    }
    const exists = placements.some((placement) => placement.instanceId === instanceId);
    if (exists) {
      onSelectModule(instanceId);
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (effectiveMode === '3d' || face === null || disabled) {
      return;
    }
    const target = getFaceForKey(layout.faces, face, event.key);
    if (target !== null) {
      event.preventDefault();
      handleSelectFace(target);
    }
  };

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    swipeStartRef.current = event.isPrimary ? { pointerId: event.pointerId, x: event.clientX, y: event.clientY } : null;
    suppressClickRef.current = false;
  };

  const handlePointerUp = (event: PointerEvent<HTMLDivElement>) => {
    const start = swipeStartRef.current;
    swipeStartRef.current = null;
    if (start === null || start.pointerId !== event.pointerId || face === null || disabled) {
      return;
    }
    const key = getSwipeKey(event.clientX - start.x, event.clientY - start.y);
    const target = key === null ? null : getFaceForKey(layout.faces, face, key);
    if (key !== null) {
      suppressClickRef.current = true;
    }
    if (target !== null) {
      handleSelectFace(target);
    }
  };

  const handleClickCapture = (event: MouseEvent<HTMLDivElement>) => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      event.preventDefault();
      event.stopPropagation();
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
      data-scene-mode={effectiveMode}
      onKeyDown={handleKeyDown}
      style={{ width: '100%', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 12, color: BRAND_TOKENS.text }}
    >
      {face === null ? (
        <p role="status" style={{ margin: 0, color: BRAND_TOKENS.textMuted }}>No modules are placed on this device.</p>
      ) : effectiveMode === '3d' ? (
        <GameBombView
          placements={placements}
          statuses={statuses}
          moduleLabels={moduleLabels}
          publicStates={publicStates}
          timerText={timerText}
          strikes={strikes}
          maxStrikes={maxStrikes}
          bombMode={bombMode}
          serial={serial}
          stickerProduct={stickerProduct}
          disabled={disabled}
          onSelectModule={handleSelectModule}
          onFaceChange={onFaceChange}
          onWebGLUnavailable={() => setWebgl2Unavailable(true)}
        />
      ) : (
        <>
          {timerText ? (
            <time
              aria-label={`Time remaining ${timerText}`}
              style={{
                alignSelf: 'center',
                fontFamily: BRAND_TOKENS.fontMono,
                fontSize: 40,
                fontWeight: 800,
                lineHeight: 1,
                fontVariantNumeric: 'tabular-nums',
                color: BRAND_TOKENS.danger,
                textShadow: '0 0 10px rgb(255 2 29 / 55%)',
              }}
            >
              {timerText}
            </time>
          ) : null}
          <div
            data-testid="device-swipe-area"
            onPointerDown={handlePointerDown}
            onPointerUp={handlePointerUp}
            onPointerCancel={() => {
              swipeStartRef.current = null;
            }}
            onClickCapture={handleClickCapture}
            style={{ width: '100%', touchAction: 'none', userSelect: 'none', WebkitUserSelect: 'none' }}
          >
            <Device2DView {...rendererProps} />
          </div>
          {renderMode === 'auto' ? (
            <p style={{ margin: 0, color: BRAND_TOKENS.textMuted, fontSize: 13, textAlign: 'center' }}>2D view: 3D graphics are not available on this device.</p>
          ) : null}
          <FaceNavigationControls layout={layout} face={face} disabled={disabled} onSelectFace={handleSelectFace} />
        </>
      )}
    </section>
  );
}
