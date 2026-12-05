import { describe, expect, it } from 'vitest';
import { createEngine, createRound } from '../../src/index.js';
import { functionShooter } from './index.js';
import { createFunctionShooterRound } from './round.js';
import {
  checkHit,
  evaluate,
  FUNCTION_SHOOTER_ID,
  FUNCTION_TYPES,
  FUNCTIONS,
  generate,
  getSliderValues,
  type FunctionShooterState,
  type FunctionType,
  type GeneratedPuzzle,
  validateShot,
} from './rules.js';

const SEED_COUNT = 1000;
const PUBLIC_STATE_KEYS = ['solved', 'targetX', 'targetY', 'type'];
const seeds = Array.from({ length: SEED_COUNT }, (_, index) => `seed-${index}-${(index * 2654435761) >>> 0}`);

function expectSolvableTarget({ publicState, solution }: GeneratedPuzzle) {
  expect(publicState.targetX).toBeGreaterThanOrEqual(5);
  expect(publicState.targetX).toBeLessThanOrEqual(10);
  expect(publicState.targetY).toBeGreaterThanOrEqual(0);
  expect(publicState.targetY).toBeLessThanOrEqual(10);
  expect(evaluate(publicState.type, solution.params, publicState.targetX)).toBe(publicState.targetY);
  expect(checkHit(publicState, solution.params)).toBe(true);
}

function linearModule(targetY: number, solved = false): FunctionShooterState {
  return { type: 'linear', targetX: 7, targetY, solved };
}

describe('generate', () => {
  it('yields a reachable target hit exactly by the hidden params over 1000 seeds', () => {
    const seenTypes = new Set<FunctionType>();
    for (const seed of seeds) {
      const puzzle = generate(seed);
      seenTypes.add(puzzle.publicState.type);
      expectSolvableTarget(puzzle);
    }
    expect([...seenTypes].sort()).toEqual([...FUNCTION_TYPES].sort());
  });

  it.each(FUNCTION_TYPES)('yields a reachable target for every seed with %s', (type) => {
    for (const seed of seeds) {
      const puzzle = generate(seed, type);
      expect(puzzle.publicState.type).toBe(type);
      expectSolvableTarget(puzzle);
    }
  });

  it.each(FUNCTION_TYPES)('keeps hidden %s params on the slider grid', (type) => {
    for (const seed of seeds) {
      const { solution, publicState } = generate(seed, type);
      expect(validateShot(publicState, solution.params)).toEqual({ ok: true, params: solution.params });
      for (const slider of FUNCTIONS[type].sliders) {
        expect(getSliderValues(slider)).toContain(solution.params[slider.name]);
      }
    }
  });

  it('returns the identical module for the same seed', () => {
    for (const seed of seeds.slice(0, 100)) {
      expect(generate(seed)).toEqual(generate(seed));
    }
    expect(generate('a')).not.toEqual(generate('b'));
  });
});

describe('getSliderValues', () => {
  it('builds exact decimal grids and leaves out an excluded zero', () => {
    const [linearK] = FUNCTIONS.linear.sliders;
    const [quadraticA] = FUNCTIONS.quadratic.sliders;
    expect(getSliderValues(linearK!)).toHaveLength(41);
    expect(getSliderValues(linearK!)).toContain(0.7);
    expect(getSliderValues(quadraticA!)).toHaveLength(40);
    expect(getSliderValues(quadraticA!)).not.toContain(0);
    expect(getSliderValues(quadraticA!)).toContain(-0.35);
  });
});

describe('checkHit', () => {
  const params = { k: 0, n: 5 };

  it('hits at exactly the 0.5 tolerance', () => {
    expect(checkHit(linearModule(5.5), params)).toBe(true);
    expect(checkHit(linearModule(4.5), params)).toBe(true);
  });

  it('misses just outside the tolerance', () => {
    expect(checkHit(linearModule(5.5001), params)).toBe(false);
    expect(checkHit(linearModule(4.4999), params)).toBe(false);
  });
});

describe('validateShot', () => {
  const module = linearModule(5);

  it('accepts params that are present, numeric, in range and on the grid', () => {
    expect(validateShot(module, { k: -1.3, n: 9.5 })).toEqual({ ok: true, params: { k: -1.3, n: 9.5 } });
  });

  it.each([
    ['a missing param', { k: 0.5 }, 'MISSING_PARAM', 'n'],
    ['an unknown param', { k: 0.5, n: 3, a: 1 }, 'UNKNOWN_PARAM', 'a'],
    ['a string param', { k: '0.5', n: 3 }, 'NOT_NUMERIC', 'k'],
    ['a null param', { k: 0.5, n: null }, 'NOT_NUMERIC', 'n'],
    ['an infinite param', { k: Infinity, n: 3 }, 'NOT_NUMERIC', 'k'],
    ['a param above the range', { k: 2.1, n: 3 }, 'OUT_OF_RANGE', 'k'],
    ['a param below the range', { k: 0.5, n: -0.5 }, 'OUT_OF_RANGE', 'n'],
    ['a param off the grid', { k: 0.55, n: 3 }, 'OFF_GRID', 'k'],
    ['a float-drifted param', { k: 0.1 + 0.2, n: 3 }, 'OFF_GRID', 'k'],
  ])('rejects %s', (_label, params, error, param) => {
    expect(validateShot(module, params)).toEqual({ ok: false, error, param });
  });

  it('rejects params that are not an object', () => {
    expect(validateShot(module, [0.5, 3])).toEqual({ ok: false, error: 'INVALID_PARAMS' });
    expect(validateShot(module, undefined)).toEqual({ ok: false, error: 'INVALID_PARAMS' });
  });

  it('rejects a zero a for quadratic and absolute', () => {
    expect(validateShot({ type: 'quadratic', solved: false }, { a: 0, p: 5, q: 5 }))
      .toEqual({ ok: false, error: 'OFF_GRID', param: 'a' });
    expect(validateShot({ type: 'absolute', solved: false }, { a: 0, p: 5, q: 5 }))
      .toEqual({ ok: false, error: 'OFF_GRID', param: 'a' });
  });

  it('rejects any shot on a solved module', () => {
    expect(validateShot(linearModule(5, true), { k: 0, n: 5 })).toEqual({ ok: false, error: 'MODULE_SOLVED' });
  });
});

describe('client-facing state', () => {
  it('never exposes hidden params through the public snapshot', () => {
    const engine = createEngine([functionShooter]);
    for (const seed of seeds.slice(0, 200)) {
      const instance = engine.generate(FUNCTION_SHOOTER_ID, seed);
      const round = createRound({ sessionId: 's', engineVersion: engine.engineVersion, revision: 0, modules: [instance] });
      const [module] = engine.getPublicState(round.snapshot).modules;
      expect(Object.keys(module!).sort()).toEqual(['moduleId', 'publicState']);
      expect(Object.keys(module!.publicState as object).sort()).toEqual(PUBLIC_STATE_KEYS);
      expect(JSON.stringify(module)).not.toContain('params');
    }
  });

  it('keeps hidden params out of the public state after a miss and a hit', () => {
    const game = createFunctionShooterRound('leak-check', 'session');
    let round = game.start(0, { durationMs: 60_000, maxStrikes: 3, strikePenaltyMs: 0, mode: 'solo', difficulty: 'easy' });
    const solution = round.snapshot.modules[0]!.solution as GeneratedPuzzle['solution'];
    const state = game.getPublicState(round)!;
    const sliders = FUNCTIONS[state.type].sliders;
    const missParams = Object.fromEntries(sliders.map((slider) => {
      const values = getSliderValues(slider);
      return [slider.name, values.find((value) => !checkHit(state, { ...solution.params, [slider.name]: value })) ?? values[0]!];
    }));
    const shots = checkHit(state, missParams) ? [solution.params] : [missParams, solution.params];

    for (const [revision, params] of shots.entries()) {
      const result = game.submitShot(round, {
        sessionId: 'session', actionId: `shot-${revision}`, moduleId: FUNCTION_SHOOTER_ID, revision, payload: { type: state.type, params },
      }, 1000 + revision);
      round = result.round;
      expect(Object.keys(game.getPublicState(round)!).sort()).toEqual(PUBLIC_STATE_KEYS);
    }
    expect(round.status).toBe('solved');
  });
});
