import { cos, sin } from '../../src/deterministic-math.js';

export const FUNCTION_SHOOTER_ID = 'function-shooter';
export const HIT_TOLERANCE = 0.5;
export const MAX_GENERATION_ATTEMPTS = 24;
export const FUNCTION_TYPES = ['linear', 'quadratic', 'sine', 'cosine', 'absolute'] as const;

export type FunctionType = (typeof FUNCTION_TYPES)[number];
export type Parameters = Readonly<Record<string, number>>;
export type Shot = { readonly type: FunctionType; readonly params: Parameters };
export type FunctionShooterState = {
  readonly type: FunctionType;
  readonly targetX: number;
  readonly targetY: number;
  readonly solved: boolean;
};

interface Slider {
  readonly name: string;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly initial: number;
  readonly fallback: number;
}

const VERTICAL_SHIFT = { min: 0, max: 10, step: 0.5, initial: 3, fallback: 5 };
const HORIZONTAL_SHIFT = { name: 'p', min: 0, max: 10, step: 0.5, initial: 5, fallback: 5 };
const AMPLITUDE = { name: 'a', min: -4, max: 4, step: 0.5, initial: 2, fallback: 0 };
const FREQUENCY = { name: 'b', min: 0.25, max: 1.5, step: 0.25, initial: 0.5, fallback: 0.5 };

export const FUNCTIONS = {
  linear: { formula: 'kx + n', sliders: [
    { name: 'k', min: -2, max: 2, step: 0.25, initial: 0.5, fallback: 0 },
    { name: 'n', ...VERTICAL_SHIFT },
  ] },
  quadratic: { formula: 'a(x − p)² + q', sliders: [
    { name: 'a', min: -1, max: 1, step: 0.25, initial: 0.5, fallback: 0 },
    HORIZONTAL_SHIFT, { name: 'q', ...VERTICAL_SHIFT },
  ] },
  sine: { formula: 'a·sin(bx) + c', sliders: [AMPLITUDE, FREQUENCY, { name: 'c', ...VERTICAL_SHIFT }] },
  cosine: { formula: 'a·cos(bx) + c', sliders: [AMPLITUDE, FREQUENCY, { name: 'c', ...VERTICAL_SHIFT }] },
  absolute: { formula: 'a|x − p| + q', sliders: [
    { name: 'a', min: -2, max: 2, step: 0.25, initial: 1, fallback: 0 },
    HORIZONTAL_SHIFT, { name: 'q', ...VERTICAL_SHIFT },
  ] },
} as const satisfies Record<FunctionType, { formula: string; sliders: readonly Slider[] }>;

export function evaluateFunction({ type, params }: Shot, x: number): number {
  const value = (name: string) => params[name]!;
  switch (type) {
    case 'linear': return value('k') * x + value('n');
    case 'quadratic': return value('a') * ((x - value('p')) * (x - value('p'))) + value('q');
    case 'sine': return value('a') * sin(value('b') * x) + value('c');
    case 'cosine': return value('a') * cos(value('b') * x) + value('c');
    case 'absolute': return value('a') * Math.abs(x - value('p')) + value('q');
  }
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined;
}

function isFunctionType(value: unknown): value is FunctionType {
  return typeof value === 'string' && Object.hasOwn(FUNCTIONS, value);
}

export function readFunctionShooterState(value: unknown): FunctionShooterState | undefined {
  const state = asRecord(value);
  if (!state) return undefined;
  const { type, targetX, targetY, solved } = state;
  if (!isFunctionType(type) || typeof targetX !== 'number' || !(targetX >= 5 && targetX <= 10)
    || typeof targetY !== 'number' || !(targetY >= 0 && targetY <= 10) || typeof solved !== 'boolean') {
    return undefined;
  }
  return { type, targetX, targetY, solved };
}

export function isShot(value: unknown): value is Shot {
  const shot = asRecord(value);
  if (!shot || !isFunctionType(shot.type)) return false;
  const params = asRecord(shot.params);
  const sliders = FUNCTIONS[shot.type].sliders;
  if (!params || Object.keys(params).length !== sliders.length) return false;

  return sliders.every(({ name, min, max, step }) => {
    const parameter = params[name];
    return Object.hasOwn(params, name) && typeof parameter === 'number' && Number.isFinite(parameter)
      && parameter >= min && parameter <= max && Number.isInteger((parameter - min) / step);
  });
}

export function isHit(state: FunctionShooterState, shot: Shot): boolean {
  return !state.solved && state.type === shot.type
    && Math.abs(evaluateFunction(shot, state.targetX) - state.targetY) <= HIT_TOLERANCE;
}

function pickGridValue(random: () => number, min: number, max: number, step: number): number {
  return min + step * Math.floor(random() * ((max - min) / step + 1));
}

export function generatePuzzle(
  random: () => number,
  type: FunctionType = FUNCTION_TYPES[Math.floor(random() * FUNCTION_TYPES.length)]!,
): { publicState: FunctionShooterState; solution: Shot } {
  const sliders = FUNCTIONS[type].sliders;
  for (let attempt = 0; attempt < MAX_GENERATION_ATTEMPTS; attempt++) {
    const targetX = pickGridValue(random, 5, 10, 0.25);
    const params = Object.fromEntries(sliders.map(({ name, min, max, step }) => [
      name, pickGridValue(random, min, max, step),
    ]));
    const solution = { type, params };
    const targetY = evaluateFunction(solution, targetX);
    if (targetY >= 0 && targetY <= 10) {
      return { publicState: { type, targetX, targetY, solved: false }, solution };
    }
  }

  return {
    publicState: { type, targetX: 7.5, targetY: 5, solved: false },
    solution: { type, params: Object.fromEntries(sliders.map(({ name, fallback }) => [name, fallback])) },
  };
}
