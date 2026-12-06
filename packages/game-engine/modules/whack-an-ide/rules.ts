import { createPrng } from '../../src/prng.js';

export const WHACK_AN_IDE_ID = 'whack-an-ide';
export const HOLE_COUNT = 9;
export const HITS_TO_SOLVE = 3;
export const POP_UP_MS = 1000;
export const POP_DELAY_MS = { min: 350, max: 750 } as const;
export const BLOCK_SIZE = 3;
export const MAX_POP_INDEX = 100_000;
export const PRODUCTS = ['rider', 'clion', 'goland', 'phpstorm', 'rubymine'] as const;

export type Product = (typeof PRODUCTS)[number];
export type WhackState = {
  readonly target: Product;
  readonly schedule: string;
  readonly cursor: number;
  readonly hits: number;
  readonly solved: boolean;
};
export type Pop = {
  readonly index: number;
  readonly hole: number;
  readonly product: Product;
  readonly delayMs: number;
};
export type WhackPayload = { readonly action: 'whack' | 'escape'; readonly pop: number };

export const PRODUCT_NAMES: Readonly<Record<Product, string>> = {
  rider: 'Rider',
  clion: 'CLion',
  goland: 'GoLand',
  phpstorm: 'PhpStorm',
  rubymine: 'RubyMine',
};

function pickIndex(random: () => number, count: number): number {
  return Math.floor(random() * count);
}

export function isProduct(value: unknown): value is Product {
  return typeof value === 'string' && (PRODUCTS as readonly string[]).includes(value);
}

function getBlock(schedule: string, target: Product, block: number): readonly Pop[] {
  const random = createPrng(`${schedule}:${block}`);
  const targetCount = random() < 0.3 ? 2 : 1;
  const first = pickIndex(random, BLOCK_SIZE);
  const second = (first + 1 + pickIndex(random, BLOCK_SIZE - 1)) % BLOCK_SIZE;
  const targetSlots = new Set(targetCount === 2 ? [first, second] : [first]);
  const others = PRODUCTS.filter((product) => product !== target);
  let previousHole = -1;
  return Array.from({ length: BLOCK_SIZE }, (_, slot) => {
    let hole = pickIndex(random, previousHole < 0 ? HOLE_COUNT : HOLE_COUNT - 1);
    if (previousHole >= 0 && hole >= previousHole) hole += 1;
    previousHole = hole;
    const product = targetSlots.has(slot) ? target : others[pickIndex(random, others.length)]!;
    const delayMs = POP_DELAY_MS.min + pickIndex(random, POP_DELAY_MS.max - POP_DELAY_MS.min + 1);
    return { index: block * BLOCK_SIZE + slot, hole, product, delayMs };
  });
}

export function getPop(state: Pick<WhackState, 'schedule' | 'target'>, index: number): Pop {
  return getBlock(state.schedule, state.target, Math.floor(index / BLOCK_SIZE))[index % BLOCK_SIZE]!;
}

export function generateWhack(random: () => number): { readonly publicState: WhackState; readonly solution: Product } {
  const target = PRODUCTS[pickIndex(random, PRODUCTS.length)]!;
  const schedule = Math.floor(random() * 0x1_0000_0000).toString(36);
  return { publicState: { target, schedule, cursor: 0, hits: 0, solved: false }, solution: target };
}

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function isWhackPayload(value: unknown): value is WhackPayload {
  if (!isRecord(value) || Object.keys(value).length !== 2) return false;
  const { action, pop } = value;
  return (action === 'whack' || action === 'escape')
    && typeof pop === 'number' && Number.isInteger(pop) && pop >= 0 && pop <= MAX_POP_INDEX;
}

export function readWhackState(value: unknown): WhackState | undefined {
  if (!isRecord(value)) return undefined;
  const { target, schedule, cursor, hits, solved } = value;
  const valid = isProduct(target) && typeof schedule === 'string' && schedule.length > 0
    && typeof cursor === 'number' && Number.isInteger(cursor) && cursor >= 0
    && typeof hits === 'number' && Number.isInteger(hits) && hits >= 0 && hits <= HITS_TO_SOLVE
    && typeof solved === 'boolean';
  return valid ? { target, schedule, cursor, hits, solved } : undefined;
}

export function readWhackTarget(value: unknown): Product | undefined {
  return readWhackState(value)?.target;
}
