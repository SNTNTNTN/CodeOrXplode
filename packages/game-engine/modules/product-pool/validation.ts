import type { ProductCode } from './questions.js';
import type { PoolPublicState } from './generator.js';
import { simulateShot } from './physics.js';
import { FULL_TURN, MIN_POWER, type Ball, type PoolShot } from './table.js';

export function isPoolShot(value: unknown): value is PoolShot {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const { angle, power } = value as Record<string, unknown>;
  return Object.keys(value).length === 2 && Object.hasOwn(value, 'angle') && Object.hasOwn(value, 'power')
    && typeof angle === 'number' && Number.isFinite(angle) && Math.abs(angle) <= FULL_TURN
    && typeof power === 'number' && Number.isFinite(power) && power >= MIN_POWER && power <= 1;
}

export function evaluatePoolShot(
  state: PoolPublicState, answer: ProductCode, shot: PoolShot, recordFrame?: (step: number, balls: readonly Ball[]) => void,
) {
  const simulation = simulateShot(state.balls, shot, recordFrame);
  const solved = simulation.pocketed.some(({ ballId }) => ballId === answer);
  const strike = simulation.pocketed.some(({ ballId }) => ballId !== 'JB' && ballId !== answer);
  return { simulation, strike, publicState: { ...state, balls: simulation.balls, solved } };
}
