import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import type { Product } from '../../../../../packages/game-engine/modules/whack-an-ide/rules.js';
import type { DeviceFace } from '../device-faces.js';
import { prefersReducedMotion } from '../render-mode.js';
import { formatModuleLabel, type ModuleStatus, type ScenePlacement } from '../scene-layout.js';
import type { GameBombMode } from './bomb-base-textures.js';
import type { ModuleFaceSlot } from './bomb-math.js';
import { GameBombWebGLScene, type GameBombPlacementInput, type GameBombRenderState } from './game-bomb-webgl.js';
import './game-bomb.css';

export interface GameBombViewProps {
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
  readonly disabled?: boolean;
  readonly onSelectModule: (instanceId: string) => void;
  readonly onFaceChange?: (face: DeviceFace) => void;
  readonly onWebGLUnavailable?: () => void;
}

interface PointerDragState {
  readonly pointerId: number;
  readonly startX: number;
  readonly startY: number;
  lastX: number;
  lastY: number;
  totalDist: number;
}

const FACE_ORDER: readonly ModuleFaceSlot[] = ['left', 'back', 'right'];
const TAP_THRESHOLD_PX = 10;

function toModuleFaceSlot(face: DeviceFace, index: number): ModuleFaceSlot {
  if (face === 'left' || face === 'back' || face === 'right') {
    return face;
  }
  return FACE_ORDER[index % FACE_ORDER.length]!;
}

function getStatusBadgeText(status: ModuleStatus): string {
  if (status === 'solved') {
    return 'Solved';
  }
  if (status === 'strike') {
    return 'Strike';
  }
  return 'Unsolved';
}

export function GameBombView({
  placements,
  statuses = {},
  moduleLabels = {},
  publicStates = {},
  timerText = '03:00',
  strikes = 0,
  maxStrikes = 3,
  bombMode = 'playing',
  serial,
  stickerProduct,
  disabled = false,
  onSelectModule,
  onFaceChange,
  onWebGLUnavailable,
}: GameBombViewProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const shakerRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<GameBombWebGLScene | null>(null);
  const dragRef = useRef<PointerDragState | null>(null);
  const prevStrikesRef = useRef(strikes);
  const [shakeKey, setShakeKey] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [hoverModule, setHoverModule] = useState(false);
  const [focusedFace, setFocusedFace] = useState<DeviceFace>('front');

  useEffect(() => {
    if (strikes > prevStrikesRef.current) {
      setShakeKey((k) => k + 1);
    }
    prevStrikesRef.current = strikes;
  }, [strikes]);

  useEffect(() => {
    const shaker = shakerRef.current;
    if (!shaker || shakeKey === 0) {
      return;
    }
    shaker.classList.remove('is-hit');
    void shaker.offsetWidth;
    shaker.classList.add('is-hit');
  }, [shakeKey]);

  const resolvedPlacements = useMemo<readonly GameBombPlacementInput[]>(() => {
    const mapped = placements.slice(0, 3).map((placement, index) => ({
      instanceId: placement.instanceId,
      moduleId: placement.moduleId,
      label: moduleLabels[placement.moduleId] ?? formatModuleLabel(placement.moduleId),
      face: toModuleFaceSlot(placement.face, index),
      status: statuses[placement.instanceId] ?? 'unsolved',
      publicState: publicStates[placement.moduleId],
    }));

    return [...mapped].sort((a, b) => FACE_ORDER.indexOf(a.face) - FACE_ORDER.indexOf(b.face));
  }, [placements, statuses, moduleLabels, publicStates]);

  const solvedCount = useMemo(
    () => resolvedPlacements.filter((item) => item.status === 'solved').length,
    [resolvedPlacements],
  );

  const renderState = useMemo<GameBombRenderState>(
    () => ({
      mode: bombMode,
      timerText,
      strikes,
      maxStrikes: Math.max(1, maxStrikes),
      solvedModules: solvedCount,
      totalModules: Math.max(1, resolvedPlacements.length),
      shakeKey,
      reducedMotion: prefersReducedMotion(),
      serial,
      stickerProduct,
      placements: resolvedPlacements,
    }),
    [bombMode, timerText, strikes, maxStrikes, solvedCount, resolvedPlacements, shakeKey, serial, stickerProduct],
  );

  const renderStateRef = useRef(renderState);
  renderStateRef.current = renderState;
  const onUnavailableRef = useRef(onWebGLUnavailable);
  onUnavailableRef.current = onWebGLUnavailable;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return undefined;
    }

    let scene: GameBombWebGLScene | null = null;
    try {
      scene = new GameBombWebGLScene(canvas, renderStateRef.current);
      sceneRef.current = scene;
    } catch {
      sceneRef.current = null;
      onUnavailableRef.current?.();
      return undefined;
    }

    const handleContextLost = (event: Event) => {
      event.preventDefault();
      scene?.dispose();
      scene = null;
      sceneRef.current = null;
      onUnavailableRef.current?.();
    };

    canvas.addEventListener('webglcontextlost', handleContextLost);

    return () => {
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      sceneRef.current = null;
      scene?.dispose();
    };
  }, []);

  useEffect(() => {
    sceneRef.current?.updateState(renderState);
  }, [renderState]);

  const snapFaces = useMemo<readonly { readonly face: DeviceFace; readonly label: string }[]>(() => {
    const list: { readonly face: DeviceFace; readonly label: string }[] = [
      { face: 'front', label: 'Front · Timer' },
      ...resolvedPlacements.map((p) => ({
        face: p.face as DeviceFace,
        label: p.face[0]!.toUpperCase() + p.face.slice(1),
      })),
    ];
    if (stickerProduct) {
      list.push({ face: 'top', label: 'Top · Sticker' });
    }
    if (serial) {
      list.push({ face: 'bottom', label: 'Bottom · Serial' });
    }
    return list;
  }, [resolvedPlacements, stickerProduct, serial]);

  const handleSnapFace = (face: DeviceFace) => {
    setFocusedFace(face);
    sceneRef.current?.focusFace(face);
    onFaceChange?.(face);
  };

  const handlePointerDown = (event: PointerEvent<HTMLCanvasElement>) => {
    if (!sceneRef.current || !event.isPrimary || event.button !== 0) {
      return;
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      lastX: event.clientX,
      lastY: event.clientY,
      totalDist: 0,
    };
    setIsDragging(true);
    sceneRef.current.onPointerDown();
  };

  const handlePointerMove = (event: PointerEvent<HTMLCanvasElement>) => {
    const scene = sceneRef.current;
    if (!scene) {
      return;
    }

    const active = dragRef.current;
    if (!active || active.pointerId !== event.pointerId) {
      if (!disabled && event.pointerType === 'mouse') {
        const hit = scene.pickModuleAtClientPoint(event.clientX, event.clientY);
        setHoverModule(hit !== null);
      }
      return;
    }

    const dx = event.clientX - active.lastX;
    const dy = event.clientY - active.lastY;
    active.lastX = event.clientX;
    active.lastY = event.clientY;
    active.totalDist += Math.hypot(dx, dy);
    scene.onPointerDrag(dx, dy);
  };

  const finishPointer = (event: PointerEvent<HTMLCanvasElement>, allowTap: boolean) => {
    const active = dragRef.current;
    if (!active || active.pointerId !== event.pointerId) {
      return;
    }
    dragRef.current = null;
    setIsDragging(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    sceneRef.current?.onPointerUp();

    if (allowTap && !disabled && active.totalDist <= TAP_THRESHOLD_PX) {
      const hitInstanceId = sceneRef.current?.pickModuleAtClientPoint(event.clientX, event.clientY) ?? null;
      if (hitInstanceId !== null) {
        onSelectModule(hitInstanceId);
      }
    }
  };

  const canvasClassName = [
    'game-bomb-canvas',
    isDragging ? 'is-dragging' : '',
    !isDragging && hoverModule && !disabled ? 'is-hover-module' : '',
    disabled ? 'is-disabled' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className="game-bomb-root" data-render-mode="3d">
      <div className="game-bomb-stage">
        <div ref={shakerRef} className="game-bomb-shaker">
          <canvas
            ref={canvasRef}
            className={canvasClassName}
            aria-label="Interactive 3D bomb device. Drag with finger to roll and tap a module face to open."
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={(e) => finishPointer(e, true)}
            onPointerCancel={(e) => finishPointer(e, false)}
            onPointerLeave={() => setHoverModule(false)}
          />
        </div>
        <span className="game-bomb-hint">Drag with finger to roll · Tap a module to open</span>
      </div>

      <nav className="game-bomb-snap-bar" aria-label="Bomb views">
        {snapFaces.map((item) => (
          <button
            key={item.face}
            type="button"
            className="game-bomb-snap-btn"
            data-active={focusedFace === item.face}
            onClick={() => handleSnapFace(item.face)}
          >
            {item.label}
          </button>
        ))}
      </nav>

      <div className="game-bomb-modules-header">
        <span className="game-bomb-modules-title">Active Modules</span>
        <span
          className="game-bomb-modules-count"
          data-complete={resolvedPlacements.length > 0 && solvedCount === resolvedPlacements.length}
        >
          {solvedCount}/{resolvedPlacements.length} Solved
        </span>
      </div>

      <div className="game-bomb-modules-grid">
        {resolvedPlacements.map((item) => (
          <button
            key={item.instanceId}
            type="button"
            className="game-bomb-module-card"
            data-status={item.status}
            disabled={disabled}
            aria-label={`${item.label} (${item.face} face) - ${getStatusBadgeText(item.status)}`}
            onClick={() => onSelectModule(item.instanceId)}
          >
            <div className="game-bomb-module-card-top">
              <span className="game-bomb-module-face">{item.face}</span>
              <span className="game-bomb-module-badge">{getStatusBadgeText(item.status)}</span>
            </div>
            <span className="game-bomb-module-name">{item.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
