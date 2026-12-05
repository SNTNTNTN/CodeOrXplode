import { describe, expect, it } from 'vitest';
import { createEngine, createPrng, deriveModuleSeed, type EngineAction } from '../../src/index.js';
import { functionShooter, getFunctionShooterManual } from './index.js';
import { createFunctionShooterRound } from './round.js';
import {
  evaluateFunction, FUNCTION_SHOOTER_ID, FUNCTION_TYPES, FUNCTIONS, generatePuzzle, isShot,
  MAX_GENERATION_ATTEMPTS, type FunctionShooterState,
} from './rules.js';

describe('Function Shooter generation', () => {
  it.each(FUNCTION_TYPES)('generates a solvable %s puzzle for 1,000 seeds', (type) => {
    for (let index = 0; index < 1_000; index++) {
      const seed = deriveModuleSeed(`${type}-${index}`, FUNCTION_SHOOTER_ID);
      const { publicState, solution } = generatePuzzle(createPrng(seed), type);
      expect(publicState).toMatchObject({ type, solved: false });
      expect(publicState.targetX).toBeGreaterThanOrEqual(5);
      expect(publicState.targetX).toBeLessThanOrEqual(10);
      expect(publicState.targetY).toBeGreaterThanOrEqual(0);
      expect(publicState.targetY).toBeLessThanOrEqual(10);
      expect(isShot(solution)).toBe(true);
      expect(evaluateFunction(solution, publicState.targetX)).toBe(publicState.targetY);
      expect(functionShooter.validate(publicState, solution, solution)).toBe(true);
    }
  });

  it('uses G01 versioned seeds to select a repeatable type and puzzle', () => {
    const engine = createEngine([functionShooter]);
    const sameVersion = createEngine([functionShooter], engine.engineVersion);
    const seen = new Set<unknown>();
    for (let index = 0; index < 100; index++) {
      const seed = `g04-${index}`;
      const generated = engine.generate(FUNCTION_SHOOTER_ID, seed);
      expect(sameVersion.generate(FUNCTION_SHOOTER_ID, seed)).toEqual(generated);
      if (isShot(generated.solution)) seen.add(generated.solution.type);
    }
    expect(seen).toEqual(new Set(FUNCTION_TYPES));
  });

  it.each([
    ['linear', [0.999, 0.999, 0.999]],
    ['quadratic', [0.999, 0.999, 0, 0.999]],
    ['sine', [0.999, 0.999, 0, 0.999]],
    ['cosine', [0.999, 0.999, 0.2, 0.999]],
    ['absolute', [0.999, 0.999, 0, 0.999]],
  ] as const)('bounds retries and falls back to a solvable %s puzzle', (type, draws) => {
    let calls = 0;
    const { publicState, solution } = generatePuzzle(() => draws[calls++ % draws.length]!, type);

    expect(calls).toBe(draws.length * MAX_GENERATION_ATTEMPTS);
    expect(publicState).toEqual({ type, targetX: 7.5, targetY: 5, solved: false });
    expect(isShot(solution)).toBe(true);
    expect(evaluateFunction(solution, publicState.targetX)).toBe(5);
  });
});

describe('Function Shooter validation', () => {
  const shot = { type: 'linear', params: { k: 0.5, n: 2 } };
  const target: FunctionShooterState = { type: 'linear', targetX: 6, targetY: 5.5, solved: false };

  it.each([4.5, 5.5])('accepts a vertical error of exactly 0.5 at y=%s', (targetY) => {
    expect(functionShooter.validate({ ...target, targetY }, null, shot)).toBe(true);
  });

  it.each([4.5 - 1e-8, 5.5 + 1e-8])('rejects a shot immediately outside tolerance at y=%s', (targetY) => {
    expect(functionShooter.validate({ ...target, targetY }, null, shot)).toBe(false);
  });

  it.each([
    ['string', '0.5'], ['null', null], ['NaN', NaN], ['infinity', Infinity],
    ['negative infinity', -Infinity], ['outside the grid', 0.1], ['outside the range', 3],
    ['near a grid point', 0.5 + 1e-12], ['missing', undefined],
  ])('rejects a %s value', (_, k) => {
    const invalid = { ...shot, params: { k, n: 2 } };
    expect(isShot(invalid)).toBe(false);
    expect(functionShooter.validate(target, null, invalid)).toBe(false);
  });

  it('rejects an unknown function, malformed parameter sets and a mismatched function', () => {
    expect(isShot(null)).toBe(false);
    expect(isShot({ type: 'constructor', params: {} })).toBe(false);
    expect(isShot({ ...shot, params: { n: 2 } })).toBe(false);
    expect(isShot({ ...shot, params: { k: 0.5, n: 2, extra: 1 } })).toBe(false);
    expect(functionShooter.validate(target, null, { type: 'absolute', params: { a: 0, p: 6, q: 5.5 } })).toBe(false);
  });
});

describe('standalone round', () => {
  it('keeps the puzzle after a miss and applies one outcome per action', () => {
    const game = createFunctionShooterRound('round-seed', 'qa');
    const solution = game.initialRound.snapshot.modules[0]?.solution;
    const start = game.start(100, {
      durationMs: 10_000, maxStrikes: 3, strikePenaltyMs: 0, mode: 'solo', difficulty: 'easy',
    });
    const publicState = game.getPublicState(start)!;
    const verticalParam = publicState.type === 'linear' ? 'n'
      : publicState.type === 'sine' || publicState.type === 'cosine' ? 'c' : 'q';
    if (!isShot(solution)) throw new Error('Expected a generated solution');
    const payload = {
      type: publicState.type,
      params: Object.fromEntries(FUNCTIONS[publicState.type].sliders.map(({ name, fallback }) => [
        name, name === verticalParam ? (publicState.targetY < 5 ? 10 : 0) : fallback,
      ])),
    };
    const action: EngineAction = {
      actionId: 'first-shot', sessionId: 'qa', revision: 0, moduleId: FUNCTION_SHOOTER_ID, payload,
    };
    const wrongType = publicState.type === 'linear'
      ? { type: 'sine', params: { a: 0, b: 0.5, c: 0 } }
      : { type: 'linear', params: { k: 0, n: 0 } };

    for (const invalid of [wrongType, { ...payload, params: {} }]) {
      expect(game.submitShot(start, { ...action, payload: invalid }, 110)).toEqual({ round: start, outcome: 'rejected' });
    }
    const missed = game.submitShot(start, action, 120);
    expect(missed).toMatchObject({ outcome: 'miss', round: { strikes: 1, snapshot: { revision: 1 } } });
    expect(game.getPublicState(missed.round)).toEqual(publicState);
    const duplicate = game.submitShot(missed.round, { ...action, revision: 1 }, 130);
    expect(duplicate).toEqual({ round: missed.round, outcome: 'rejected' });

    const hit = { ...action, actionId: 'second-shot', payload: solution, revision: 1 };
    expect(game.submitShot(missed.round, { ...hit, revision: 0 }, 131)).toEqual({ round: missed.round, outcome: 'rejected' });
    const solved = game.submitShot(missed.round, hit, 140);
    expect(solved).toMatchObject({ outcome: 'hit', round: { strikes: 1, status: 'solved', snapshot: { revision: 2 } } });
    expect(game.submitShot(solved.round, { ...hit, revision: 2 }, 150)).toEqual({ round: solved.round, outcome: 'rejected' });
  });

  it('projects only type, target and status, and publishes instance-independent rules', () => {
    const game = createFunctionShooterRound('private-seed', 'qa');
    const state = game.getPublicState(game.initialRound)!;

    expect(JSON.parse(JSON.stringify(state))).toStrictEqual({
      type: state.type, targetX: state.targetX, targetY: state.targetY, solved: false,
    });
    const manual = getFunctionShooterManual('easy');
    expect(Object.keys(manual).sort()).toEqual(['difficulty', 'moduleId', 'rules', 'title', 'visibleInformation']);
    expect(manual.rules).toHaveLength(6);
    expect(JSON.stringify(manual)).not.toMatch(/private-seed|targetX|targetY|solution|"params"/);
    expect(getFunctionShooterManual('hard')).toEqual({ ...manual, difficulty: 'hard' });
  });
});
