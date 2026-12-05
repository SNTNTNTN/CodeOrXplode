import { readPoolState } from '../../../../../packages/game-engine/modules/product-pool/definition.js';
import { MAX_SHOT_STEPS, MIN_SHOT_MS, simulateShot, STEPS_PER_SECOND } from '../../../../../packages/game-engine/modules/product-pool/physics.js';
import type { ShotPlayback, ShotSummary } from '../../../../../packages/game-engine/modules/product-pool/round.js';
import type { Ball } from '../../../../../packages/game-engine/modules/product-pool/table.js';
import { isPoolShot } from '../../../../../packages/game-engine/modules/product-pool/validation.js';
import type { ModuleAttempt } from '../registry.js';

export const MAX_POOL_SETTLE_MS = Math.max(MIN_SHOT_MS, Math.ceil(1000 * MAX_SHOT_STEPS / STEPS_PER_SECOND));

export interface PoolAttemptReplay {
  readonly playback: ShotPlayback;
  readonly summary: ShotSummary;
}

export function replayPoolAttempt(attempt: ModuleAttempt | undefined, solved: boolean): PoolAttemptReplay | undefined {
  const previous = readPoolState(attempt?.previousState);
  if (!attempt || attempt.outcome === 'rejected' || !previous || !isPoolShot(attempt.payload)) return undefined;
  const frames: (readonly Ball[])[] = [];
  const simulation = simulateShot(previous.balls, attempt.payload, (step, balls) => { frames[step] = balls; });
  const durationMs = Math.max(MIN_SHOT_MS, Math.ceil(1000 * simulation.steps / STEPS_PER_SECOND));
  return {
    playback: { startedAt: attempt.at, durationMs, frames },
    summary: { solved, strike: attempt.outcome === 'miss', durationMs, steps: simulation.steps, pocketed: simulation.pocketed },
  };
}

export function getPoolSettleMs(attempt: ModuleAttempt | undefined): number {
  return replayPoolAttempt(attempt, false)?.playback.durationMs ?? MAX_POOL_SETTLE_MS;
}
