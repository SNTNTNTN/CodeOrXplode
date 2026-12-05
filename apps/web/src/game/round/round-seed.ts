export const SEED_PARAM = 'seed';

export function createRoundSeed(random: () => number = Math.random): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return Array.from({ length: 4 }, () => Math.floor(random() * 0x1_0000_0000).toString(36)).join('');
}

export function resolveRoundSeed(requested: string | null, createSeed: () => string = createRoundSeed): string {
  const trimmed = requested?.trim();
  return trimmed ? trimmed : createSeed();
}
