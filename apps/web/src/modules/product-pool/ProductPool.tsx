import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { ModuleContainer } from '@codeorxplode/ui';
import type { PoolPublicState, ShotPlayback, ShotSummary } from '../../../../../packages/game-engine/modules/product-pool/index.js';
import { STEPS_PER_SECOND } from '../../../../../packages/game-engine/modules/product-pool/physics.js';
import {
  BALL_RADIUS, distance, type Point, type PoolShot,
} from '../../../../../packages/game-engine/modules/product-pool/table.js';
import { shotFromPull } from './controls.js';
import { BALL_LOGOS_LOADED, drawTable, FRAME_HEIGHT, FRAME_WIDTH, RAIL_WIDTH } from './draw-table.js';

export interface ProductPoolProps {
  readonly publicState: PoolPublicState;
  readonly playback?: ShotPlayback;
  readonly lastShot?: ShotSummary;
  readonly disabled?: boolean;
  readonly onAction: (shot: PoolShot) => void;
}

type Drag = { readonly pointerId: number; readonly cue: Point; readonly start: Point };

function readPointer(event: PointerEvent<HTMLCanvasElement>) {
  const bounds = event.currentTarget.getBoundingClientRect();
  return {
    point: {
      x: FRAME_WIDTH * (event.clientX - bounds.left) / bounds.width - RAIL_WIDTH,
      y: FRAME_HEIGHT * (event.clientY - bounds.top) / bounds.height - RAIL_WIDTH,
    },
    scale: bounds.width / FRAME_WIDTH,
  };
}

export function ProductPool({ publicState, playback, lastShot, disabled, onAction }: ProductPoolProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const drag = useRef<Drag | undefined>(undefined);
  const [aim, setAim] = useState<PoolShot>();
  const [logosLoaded, setLogosLoaded] = useState(false);
  const locked = Boolean(playback || disabled || publicState.solved);

  useEffect(() => {
    if (locked) {
      drag.current = undefined;
      setAim(undefined);
    }
  }, [locked]);

  useEffect(() => {
    let mounted = true;
    void BALL_LOGOS_LOADED.then(() => {
      if (mounted) setLogosLoaded(true);
    });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    const context = canvas.current?.getContext('2d');
    if (!context) return;
    context.setTransform(2, 0, 0, 2, RAIL_WIDTH * 2, RAIL_WIDTH * 2);
    if (!playback) {
      drawTable(context, publicState.balls, locked ? undefined : aim, publicState.solved);
      return;
    }

    let request: number;
    function animate() {
      if (!context || !playback) return;
      const elapsed = Math.max(0, Date.now() - playback.startedAt);
      const index = Math.min(playback.frames.length - 1, Math.floor(elapsed * STEPS_PER_SECOND / 1000));
      const frame = playback.frames[index];
      if (frame) drawTable(context, frame);
      if (elapsed < playback.durationMs) request = requestAnimationFrame(animate);
    }
    animate();
    return () => cancelAnimationFrame(request);
  }, [aim, locked, logosLoaded, playback, publicState.balls, publicState.solved]);

  function onPointerDown(event: PointerEvent<HTMLCanvasElement>): void {
    if (locked || drag.current || !event.isPrimary || event.button !== 0) return;
    const cue = publicState.balls.find(({ id }) => id === 'JB');
    const { point, scale } = readPointer(event);
    if (!cue || distance(cue, point) > Math.max(BALL_RADIUS, 22 / scale)) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { pointerId: event.pointerId, cue, start: point };
  }

  function readShot(event: PointerEvent<HTMLCanvasElement>, active: Drag): PoolShot | undefined {
    const { point, scale } = readPointer(event);
    return shotFromPull(active.cue, point, active.start, scale);
  }

  function onPointerMove(event: PointerEvent<HTMLCanvasElement>): void {
    const active = drag.current;
    if (!locked && active?.pointerId === event.pointerId) setAim(readShot(event, active));
  }

  function finishDrag(event: PointerEvent<HTMLCanvasElement>, fire: boolean): void {
    const active = drag.current;
    if (active?.pointerId !== event.pointerId) return;
    drag.current = undefined;
    setAim(undefined);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    const shot = fire && !locked ? readShot(event, active) : undefined;
    if (shot) onAction(shot);
  }

  let status = 'Aim from the cue ball';
  if (lastShot) {
    const label = lastShot.solved ? (lastShot.strike ? 'Solved · strike added' : 'Target potted')
      : lastShot.strike ? 'Wrong product · strike added' : 'No product potted';
    status = `${label} · ${(lastShot.durationMs / 1000).toFixed(2)} s`;
  }
  if (playback) status = 'Shot in progress';
  else if (publicState.solved && !lastShot) status = 'Target potted';

  return (
    <ModuleContainer label="Product Pool" title={
        <>
          Product Pool
          <span style={{ display: 'block', marginTop: 4, fontSize: 14, fontWeight: 400, lineHeight: 1.4 }}>
            {publicState.prompt}
          </span>
        </>
      } status={status}
      stageAspectRatio={FRAME_WIDTH / FRAME_HEIGHT}>
      <canvas
        ref={canvas}
        role="img"
        aria-label="Product Pool table"
        aria-busy={Boolean(playback)}
        aria-disabled={locked}
        width={FRAME_WIDTH * 2}
        height={FRAME_HEIGHT * 2}
        style={{ width: '100%', height: '100%', touchAction: 'none', cursor: locked ? 'default' : 'crosshair' }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={(event) => finishDrag(event, true)}
        onPointerCancel={(event) => finishDrag(event, false)}
        onLostPointerCapture={(event) => finishDrag(event, false)}
      />
      <p style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clipPath: 'inset(50%)' }}>
        Available balls: {publicState.balls.map(({ id }) => id).join(', ')}
      </p>
    </ModuleContainer>
  );
}
