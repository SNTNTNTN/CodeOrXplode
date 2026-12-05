import { cos, sin } from '../../src/deterministic-math.js';
import { createPrng } from '../../src/prng.js';

export const FUNCTION_SHOOTER_ID = 'function-shooter';
export const HIT_TOLERANCE = 0.5;
export const PREVIEW_MAX_X = 2.5;
export const PLOT_MAX = 10;
export const TARGET_X_RANGE = { min: 5, max: 10 } as const;
export const TARGET_Y_RANGE = { min: 0, max: 10 } as const;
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
export type GeneratedPuzzle = { readonly publicState: FunctionShooterState; readonly solution: Shot };

export interface SliderConfig {
  readonly name: string;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly initial: number;
  readonly excludeZero?: boolean;
}

export interface FunctionConfig {
  readonly formula: string;
  readonly sliders: readonly SliderConfig[];
}

export type ShotError =
  | 'MODULE_SOLVED'
  | 'INVALID_PARAMS'
  | 'MISSING_PARAM'
  | 'UNKNOWN_PARAM'
  | 'NOT_NUMERIC'
  | 'OUT_OF_RANGE'
  | 'OFF_GRID';

export type ShotValidation =
  | { readonly ok: true; readonly params: Parameters }
  | { readonly ok: false; readonly error: ShotError; readonly param?: string };

const VERTICAL_SHIFT = { min: 0, max: 10, step: 0.5, initial: 3 };
const HORIZONTAL_SHIFT: SliderConfig = { name: 'p', min: 0, max: 10, step: 0.5, initial: 5 };
const WAVE_SLIDERS: readonly SliderConfig[] = [
  { name: 'a', min: 0.5, max: 4, step: 0.5, initial: 2 },
  { name: 'b', min: 0.2, max: 2, step: 0.1, initial: 0.5 },
  { name: 'c', ...VERTICAL_SHIFT },
];

export const FUNCTIONS: Readonly<Record<FunctionType, FunctionConfig>> = {
  linear: {
    formula: 'k·x + n',
    sliders: [{ name: 'k', min: -2, max: 2, step: 0.1, initial: 0.5 }, { name: 'n', ...VERTICAL_SHIFT }],
  },
  quadratic: {
    formula: 'a·(x − p)² + q',
    sliders: [
      { name: 'a', min: -1, max: 1, step: 0.05, initial: 0.5, excludeZero: true },
      HORIZONTAL_SHIFT,
      { name: 'q', ...VERTICAL_SHIFT },
    ],
  },
  sine: { formula: 'a·sin(b·x) + c', sliders: WAVE_SLIDERS },
  cosine: { formula: 'a·cos(b·x) + c', sliders: WAVE_SLIDERS },
  absolute: {
    formula: 'a·|x − p| + q',
    sliders: [
      { name: 'a', min: -2, max: 2, step: 0.1, initial: 1, excludeZero: true },
      HORIZONTAL_SHIFT,
      { name: 'q', ...VERTICAL_SHIFT },
    ],
  },
};

function countDecimals(value: number): number {
  return (String(value).split('.')[1] ?? '').length;
}

const sliderValueCache = new WeakMap<SliderConfig, readonly number[]>();

export function getSliderValues(slider: SliderConfig): readonly number[] {
  const cached = sliderValueCache.get(slider);
  if (cached) return cached;
  const decimals = Math.max(countDecimals(slider.step), countDecimals(slider.min));
  const count = Math.round((slider.max - slider.min) / slider.step) + 1;
  const values = Array.from({ length: count }, (_, index) => Number((slider.min + index * slider.step).toFixed(decimals)))
    .filter((value) => !(slider.excludeZero && value === 0));
  sliderValueCache.set(slider, values);
  return values;
}

export function evaluate(type: FunctionType, params: Parameters, x: number): number {
  const value = (name: string) => params[name]!;
  switch (type) {
    case 'linear': return value('k') * x + value('n');
    case 'quadratic': return value('a') * ((x - value('p')) * (x - value('p'))) + value('q');
    case 'sine': return value('a') * sin(value('b') * x) + value('c');
    case 'cosine': return value('a') * cos(value('b') * x) + value('c');
    case 'absolute': return value('a') * Math.abs(x - value('p')) + value('q');
  }
}

export function checkHit(module: Pick<FunctionShooterState, 'type' | 'targetX' | 'targetY'>, params: Parameters): boolean {
  return Math.abs(evaluate(module.type, params, module.targetX) - module.targetY) <= HIT_TOLERANCE;
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined;
}

export function isFunctionType(value: unknown): value is FunctionType {
  return typeof value === 'string' && Object.hasOwn(FUNCTIONS, value);
}

export function readFunctionShooterState(value: unknown): FunctionShooterState | undefined {
  const state = asRecord(value);
  if (!state) return undefined;
  const { type, targetX, targetY, solved } = state;
  if (!isFunctionType(type) || typeof targetX !== 'number'
    || !(targetX >= TARGET_X_RANGE.min && targetX <= TARGET_X_RANGE.max)
    || typeof targetY !== 'number' || !(targetY >= TARGET_Y_RANGE.min && targetY <= TARGET_Y_RANGE.max)
    || typeof solved !== 'boolean') {
    return undefined;
  }
  return { type, targetX, targetY, solved };
}

function validateParameter(slider: SliderConfig, value: unknown): ShotError | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 'NOT_NUMERIC';
  if (value < slider.min || value > slider.max) return 'OUT_OF_RANGE';
  return getSliderValues(slider).includes(value) ? undefined : 'OFF_GRID';
}

export function validateParams(type: FunctionType, value: unknown): ShotValidation {
  const params = asRecord(value);
  if (!params) return { ok: false, error: 'INVALID_PARAMS' };
  const { sliders } = FUNCTIONS[type];
  const unknownParam = Object.keys(params).find((name) => !sliders.some((slider) => slider.name === name));
  if (unknownParam !== undefined) return { ok: false, error: 'UNKNOWN_PARAM', param: unknownParam };

  for (const slider of sliders) {
    if (!Object.hasOwn(params, slider.name)) return { ok: false, error: 'MISSING_PARAM', param: slider.name };
    const error = validateParameter(slider, params[slider.name]);
    if (error) return { ok: false, error, param: slider.name };
  }
  return { ok: true, params: params as Parameters };
}

export function validateShot(module: Pick<FunctionShooterState, 'type' | 'solved'>, params: unknown): ShotValidation {
  return module.solved ? { ok: false, error: 'MODULE_SOLVED' } : validateParams(module.type, params);
}

export function isShot(value: unknown): value is Shot {
  const shot = asRecord(value);
  return shot !== undefined && isFunctionType(shot.type) && validateParams(shot.type, shot.params).ok;
}

function pickValue(random: () => number, values: readonly number[]): number {
  return values[Math.floor(random() * values.length)]!;
}

function pickTargetX(random: () => number): number {
  const { min, max } = TARGET_X_RANGE;
  return Math.round((min + random() * (max - min)) * 100) / 100;
}

function isReachableY(y: number): boolean {
  return y >= TARGET_Y_RANGE.min && y <= TARGET_Y_RANGE.max;
}

export function generatePuzzle(
  random: () => number,
  type: FunctionType = FUNCTION_TYPES[Math.floor(random() * FUNCTION_TYPES.length)]!,
): GeneratedPuzzle {
  const { sliders } = FUNCTIONS[type];
  for (;;) {
    const params = Object.fromEntries(sliders.map((slider) => [slider.name, pickValue(random, getSliderValues(slider))]));
    const targetX = pickTargetX(random);
    const targetY = evaluate(type, params, targetX);
    if (isReachableY(targetY)) {
      return { publicState: { type, targetX, targetY, solved: false }, solution: { type, params } };
    }
  }
}

export function generate(seed: string, type?: FunctionType): GeneratedPuzzle {
  return generatePuzzle(createPrng(seed), type);
}
