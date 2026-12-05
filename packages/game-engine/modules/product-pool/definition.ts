import type { ResolvedModuleDefinition, StateValue } from '../../src/index.js';
import { generatePool, type PoolPublicState } from './generator.js';
import { PRODUCTS, type ProductCode } from './questions.js';
import { PRODUCT_POOL_ID } from './table.js';
import { evaluatePoolShot, isPoolShot } from './validation.js';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isBall(value: unknown): boolean {
  return isRecord(value) && typeof value.id === 'string'
    && typeof value.x === 'number' && Number.isFinite(value.x)
    && typeof value.y === 'number' && Number.isFinite(value.y);
}

export function readPoolState(value: unknown): PoolPublicState | undefined {
  if (!isRecord(value) || typeof value.prompt !== 'string' || typeof value.solved !== 'boolean'
    || !Array.isArray(value.balls) || !value.balls.every(isBall)) return undefined;
  return value as PoolPublicState;
}

function isProductCode(value: unknown): value is ProductCode {
  return typeof value === 'string' && Object.hasOwn(PRODUCTS, value);
}

export const productPool: ResolvedModuleDefinition = {
  moduleId: PRODUCT_POOL_ID,
  generate(random) {
    const { publicState, solution } = generatePool(random);
    return { publicState: publicState as unknown as StateValue, solution };
  },
  validateAttempt: isPoolShot,
  resolveAttempt(publicState, solution, payload) {
    const state = readPoolState(publicState);
    if (!state || state.solved || !isProductCode(solution) || !isPoolShot(payload)) return undefined;
    const result = evaluatePoolShot(state, solution, payload);
    return { publicState: result.publicState as unknown as StateValue, hit: !result.strike };
  },
  isSolved(publicState) {
    return readPoolState(publicState)?.solved === true;
  },
};
