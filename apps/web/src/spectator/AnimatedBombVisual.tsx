import { useEffect, useRef, useState, type PointerEvent } from 'react';
import type { PublicFunctionShooterShot } from '../admin';
import { BombWebGLScene } from './bomb-webgl';

export type BombVisualMode = 'idle' | 'playing' | 'caution' | 'critical' | 'solved' | 'failed';

export interface AnimatedBombVisualProps {
  readonly mode?: BombVisualMode;
  readonly strikes?: number;
  readonly maxStrikes?: number;
  readonly solvedModules?: number;
  readonly totalModules?: number;
  readonly timerText?: string;
  readonly activeCount?: number;
  readonly shakeKey?: number;
  readonly latestShot?: PublicFunctionShooterShot;
}

const CONTEXT_RECOVERY_DELAY_MS = 3000;

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function AnimatedBombVisual({
  mode = 'idle',
  strikes = 0,
  maxStrikes = 3,
  solvedModules = 0,
  totalModules = 4,
  timerText = '03:00',
  shakeKey = 0,
  latestShot,
}: AnimatedBombVisualProps) {
  const safeMaxStrikes = Math.max(1, maxStrikes);
  const safeTotalModules = Math.max(1, totalModules);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const shakerRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<BombWebGLScene | null>(null);
  const dragRef = useRef<{ readonly pointerId: number; lastX: number; lastY: number } | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [canvasEpoch, setCanvasEpoch] = useState(0);

  const renderState = {
    mode,
    timerText,
    strikes,
    maxStrikes: safeMaxStrikes,
    solvedModules,
    totalModules: safeTotalModules,
    shakeKey,
    latestShot,
    reducedMotion: prefersReducedMotion(),
  };
  const renderStateRef = useRef(renderState);
  renderStateRef.current = renderState;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return undefined;
    }

    let scene: BombWebGLScene | null = null;
    let remountTimer: number | undefined;

    function scheduleRemount() {
      window.clearTimeout(remountTimer);
      remountTimer = window.setTimeout(() => setCanvasEpoch((epoch) => epoch + 1), CONTEXT_RECOVERY_DELAY_MS);
    }

    function createScene() {
      scene?.dispose();
      try {
        scene = new BombWebGLScene(canvas!, renderStateRef.current);
        sceneRef.current = scene;
        setWebglFailed(false);
      } catch {
        scene = null;
        sceneRef.current = null;
        setWebglFailed(true);
        scheduleRemount();
      }
    }

    function handleContextLost(event: Event) {
      event.preventDefault();
      scene?.dispose();
      scene = null;
      sceneRef.current = null;
      scheduleRemount();
    }

    function handleContextRestored() {
      window.clearTimeout(remountTimer);
      createScene();
    }

    canvas.addEventListener('webglcontextlost', handleContextLost);
    canvas.addEventListener('webglcontextrestored', handleContextRestored);
    createScene();

    return () => {
      window.clearTimeout(remountTimer);
      canvas.removeEventListener('webglcontextlost', handleContextLost);
      canvas.removeEventListener('webglcontextrestored', handleContextRestored);
      sceneRef.current = null;
      scene?.dispose();
    };
  }, [canvasEpoch]);

  useEffect(() => {
    sceneRef.current?.updateState(renderState);
  }, [mode, timerText, strikes, safeMaxStrikes, solvedModules, safeTotalModules, shakeKey, latestShot]);

  useEffect(() => {
    const shaker = shakerRef.current;
    if (!shaker || shakeKey === 0) {
      return;
    }
    shaker.classList.remove('jb-cube-shaker-hit');
    void shaker.offsetWidth;
    shaker.classList.add('jb-cube-shaker-hit');
  }, [shakeKey]);

  const allowInspectDrag = !import.meta.env.PROD;

  function handlePointerDown(event: PointerEvent<HTMLCanvasElement>) {
    if (!allowInspectDrag || !sceneRef.current || !event.isPrimary || event.button !== 0) {
      return;
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = { pointerId: event.pointerId, lastX: event.clientX, lastY: event.clientY };
    setIsDragging(true);
    sceneRef.current.onPointerDown();
  }

  function handlePointerMove(event: PointerEvent<HTMLCanvasElement>) {
    const active = dragRef.current;
    if (!active || active.pointerId !== event.pointerId || !sceneRef.current) {
      return;
    }
    const dx = event.clientX - active.lastX;
    const dy = event.clientY - active.lastY;
    active.lastX = event.clientX;
    active.lastY = event.clientY;
    sceneRef.current.onPointerDrag(dx, dy);
  }

  function handlePointerUp(event: PointerEvent<HTMLCanvasElement>) {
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
  }

  return (
    <div className={`jb-bomb-stage jb-bomb-${mode}`} aria-hidden="true">
      <div ref={shakerRef} className="jb-cube-shaker">
        {webglFailed ? (
          <div className="jb-bomb-fallback">
            <div className="jb-face-trim" />
            <div className="jb-face-header">
              <span className="jb-face-tag">JB-C4 // DEFUSE</span>
              <div className="jb-face-leds">
                {Array.from({ length: safeMaxStrikes }, (_, index) => (
                  <span
                    key={index}
                    className={`jb-face-led ${index < strikes ? 'jb-face-led-hot' : ''}`}
                  />
                ))}
              </div>
            </div>
            <div className="jb-face-timer">{timerText}</div>
            <div
              className="jb-face-bars"
              style={{ gridTemplateColumns: `repeat(${safeTotalModules}, 1fr)` }}
            >
              {Array.from({ length: safeTotalModules }, (_, index) => (
                <span
                  key={index}
                  className={`jb-face-bar ${index < solvedModules ? 'jb-face-bar-solved' : ''}`}
                />
              ))}
            </div>
          </div>
        ) : null}
        <div className="jb-bomb-canvas-wrap" style={webglFailed ? { display: 'none' } : undefined}>
          <canvas
            key={canvasEpoch}
            ref={canvasRef}
            className={`jb-bomb-canvas ${allowInspectDrag ? 'is-interactive' : ''} ${
              isDragging ? 'is-dragging' : ''
            }`}
            onPointerDown={allowInspectDrag ? handlePointerDown : undefined}
            onPointerMove={allowInspectDrag ? handlePointerMove : undefined}
            onPointerUp={allowInspectDrag ? handlePointerUp : undefined}
            onPointerCancel={allowInspectDrag ? handlePointerUp : undefined}
          />
        </div>
      </div>
      <div className="jb-cube-shadow" />
      {!import.meta.env.PROD && !webglFailed ? (
        <span className="jb-bomb-inspect-hint">DRAG TO INSPECT · 3D</span>
      ) : null}
    </div>
  );
}
