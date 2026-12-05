import { generateLayout } from '@codeorxplode/game-engine';
import type { ScenePlacement } from './scene-layout.js';

export const LATERAL_PLACEMENTS: readonly ScenePlacement[] = [
  { instanceId: 'front:0', moduleId: 'function-shooter', face: 'front', slot: 0 },
  { instanceId: 'front:2', moduleId: 'product-pool', face: 'front', slot: 2 },
  { instanceId: 'right:1', moduleId: 'test-module', face: 'right', slot: 1 },
  { instanceId: 'back:0', moduleId: 'product-pool', face: 'back', slot: 0 },
  { instanceId: 'left:2', moduleId: 'function-shooter', face: 'left', slot: 2 },
];

export const SIX_FACE_PLACEMENTS: readonly ScenePlacement[] = [
  ...LATERAL_PLACEMENTS,
  { instanceId: 'top:0', moduleId: 'wires', face: 'top', slot: 0 },
  { instanceId: 'bottom:1', moduleId: 'keypad', face: 'bottom', slot: 1 },
];

export function engineLayout(seed: string): readonly ScenePlacement[] {
  return generateLayout(seed, { difficulty: 'hard', allowedModuleIds: ['a', 'b', 'c', 'd', 'e'] });
}
