import { createPrng } from './prng.js';

const moduleCounts = { easy: 3, medium: 4, hard: 5 } as const;
const faces = ['front', 'right', 'back', 'left'] as const;
const slots = faces.flatMap((face) => [0, 1, 2].map((slot) => ({ face, slot })));

export type Difficulty = keyof typeof moduleCounts;
export type BombFace = (typeof faces)[number];

export interface LayoutConfig {
  readonly difficulty: Difficulty;
  readonly allowedModuleIds: readonly string[];
}

export interface ModulePlacement {
  readonly instanceId: string;
  readonly moduleId: string;
  readonly face: BombFace;
  readonly slot: number;
}

function sample<T>(pool: readonly T[], count: number, random: () => number): T[] {
  const available = [...pool];
  return Array.from({ length: count }, () => {
    const index = Math.floor(random() * available.length);
    return available.splice(index, 1)[0]!;
  });
}

export function generateLayout(seed: string, config: LayoutConfig): readonly ModulePlacement[] {
  const { difficulty, allowedModuleIds } = config;
  if (!Object.hasOwn(moduleCounts, difficulty)) {
    throw new RangeError(`Unsupported layout difficulty: ${difficulty}`);
  }

  const count = moduleCounts[difficulty];
  const moduleIds = [...new Set(allowedModuleIds)].sort();
  if (moduleIds.length < count) {
    throw new RangeError(`${difficulty} requires at least ${count} distinct module types`);
  }

  const drawModules = createPrng(JSON.stringify(['layout-g03', 'modules', seed, difficulty]));
  const drawSlots = createPrng(JSON.stringify(['layout-g03', 'slots', seed, difficulty]));
  const selected = sample(moduleIds, count, drawModules);

  return sample(slots, count, drawSlots).map(({ face, slot }, index) => ({
    instanceId: `${face}:${slot}`,
    moduleId: selected[index]!,
    face,
    slot,
  }));
}
