import { distance, FULL_PULL_DISTANCE, MIN_POWER, type Point, type PoolShot } from '../../../../../packages/game-engine/modules/product-pool/table.js';

export function shotFromPull(cue: Point, pointer: Point, start: Point, pixelsPerUnit: number): PoolShot | undefined {
  if (distance(start, pointer) * pixelsPerUnit < 8) return undefined;
  const pull = distance(cue, pointer);
  const power = Math.min(1, pull / FULL_PULL_DISTANCE);
  if (pull * pixelsPerUnit < 12 || power < MIN_POWER) return undefined;
  return { angle: Math.atan2(cue.y - pointer.y, cue.x - pointer.x), power };
}
