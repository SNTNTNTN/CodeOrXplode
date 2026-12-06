import { createUniqueId } from './unique-id.js';

export const SEED_PARAM = 'seed';

export function createRoundSeed(random: () => number = Math.random): string {
  return createUniqueId(random);
}

export function resolveRoundSeed(requested: string | null, createSeed: () => string = createRoundSeed): string {
  const trimmed = requested?.trim();
  return trimmed ? trimmed : createSeed();
}
