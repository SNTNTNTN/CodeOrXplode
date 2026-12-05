// Pure TypeScript game engine.
// Do NOT import React, the DOM or any networking code here (see AGENTS.md).
import type { GameSnapshot, ModuleAction, ModuleInstance } from '@codeorxplode/shared';

// TODO: implement
export function generate(_moduleId: string, _seed: string): ModuleInstance {
  throw new Error('not implemented');
}

// TODO: implement
export function reduceAction(_snapshot: GameSnapshot, _action: ModuleAction): GameSnapshot {
  throw new Error('not implemented');
}

// TODO: implement
export function validate(_snapshot: GameSnapshot, _action: ModuleAction): boolean {
  throw new Error('not implemented');
}

// TODO: implement
export function getPublicState(_snapshot: GameSnapshot): unknown {
  throw new Error('not implemented');
}
