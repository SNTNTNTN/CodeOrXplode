import { readFileSync, writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { generatePool } from '../../modules/product-pool/generator.js';
import { MAX_SHOT_STEPS, simulateShot } from '../../modules/product-pool/physics.js';
import { createPrng, deriveModuleSeed, ENGINE_VERSION } from '../index.js';
import {
  parseReplay, readReplay, REPLAY_FORMAT, ReplayError, replayResultsEqual, runReplay, serializeReplay,
  type EngineReplay, type ReplayErrorCode, type ReplayResult,
} from './index.js';

type ReplayFixture = { cases: string[]; replay: EngineReplay; expected: ReplayResult | null };

const FIXTURE_NAMES = ['function-shooter', 'product-pool', 'product-pool-unsolved'] as const;

function fixtureUrl(name: string): URL {
  return new URL(`../../fixtures/${name}.replay.json`, import.meta.url);
}

function loadFixture(name: string): ReplayFixture {
  const fixture = JSON.parse(readFileSync(fixtureUrl(name), 'utf8')) as ReplayFixture;
  if (process.env.UPDATE_REPLAY_FIXTURES) {
    fixture.expected = runReplay(parseReplay(serializeReplay(fixture.replay)));
    writeFileSync(fixtureUrl(name), `${JSON.stringify(fixture, null, 2)}\n`);
  }
  return fixture;
}

const FIXTURES = Object.fromEntries(FIXTURE_NAMES.map((name) => [name, loadFixture(name)])) as Record<
  (typeof FIXTURE_NAMES)[number], ReplayFixture
>;

function outcomes(result: ReplayResult) {
  return Object.fromEntries(result.actions.map(({ actionId, accepted, strike, solved }, index) =>
    [`${index}:${actionId}`, [accepted, strike, solved]]));
}

function withActions(replay: EngineReplay, actions: EngineReplay['actions'], changes: Partial<EngineReplay> = {}): EngineReplay {
  return { ...replay, ...changes, actions };
}

function expectReplayError(run: () => unknown, code: ReplayErrorCode) {
  try {
    run();
  } catch (error) {
    expect(error).toBeInstanceOf(ReplayError);
    expect((error as ReplayError).code).toBe(code);
    return;
  }
  throw new Error(`Expected ReplayError ${code}`);
}

describe('replay fixtures', () => {
  it.each(FIXTURE_NAMES)('%s targets the current engine and has a recorded result', (name) => {
    const { replay, expected } = FIXTURES[name];
    expect(replay.engineVersion).toBe(ENGINE_VERSION);
    expect(expected).not.toBeNull();
  });

  it.each(FIXTURE_NAMES)('%s reproduces the recorded result after JSON serialization and reload', (name) => {
    const { replay, expected } = FIXTURES[name];
    const reloaded = parseReplay(serializeReplay(readReplay(replay)));
    const result = runReplay(reloaded);
    expect(result).toEqual(expected);
    expect(replayResultsEqual(result, expected!)).toBe(true);
    expect(runReplay(replay)).toEqual(result);
    expect(JSON.parse(JSON.stringify(result))).toEqual(result);
  });

  it.each(FIXTURE_NAMES)('%s does not depend on the wall-clock start time', (name) => {
    const { replay, expected } = FIXTURES[name];
    expect(runReplay({ ...replay, startedAt: replay.startedAt + 86_400_000 })).toEqual(expected);
  });

  it('detects a tampered score claim', () => {
    const expected = FIXTURES['function-shooter'].expected!;
    expect(replayResultsEqual(runReplay(FIXTURES['function-shooter'].replay), { ...expected, scoreMs: expected.scoreMs! - 1 }))
      .toBe(false);
  });
});

describe('Function Shooter replay', () => {
  const { replay, expected } = FIXTURES['function-shooter'];

  it('misses just outside the tolerance, hits exactly on it and rejects every invalid action', () => {
    expect(outcomes(expected!)).toEqual({
      '0:near-miss': [true, true, false],
      '1:nan-param': [false, false, false],
      '2:out-of-range': [false, false, false],
      '3:off-grid': [false, false, false],
      '4:unknown-type': [false, false, false],
      '5:other-type': [false, false, false],
      '6:near-miss': [false, false, false],
      '7:stale': [false, false, false],
      '8:boundary-hit': [true, false, true],
      '9:after-end': [false, false, false],
    });
    expect(expected).toMatchObject({
      status: 'solved', reason: 'completed', strikes: 1, revision: 2, scoreMs: 19_000, endedAtMs: 9_000,
    });
  });

  it('keeps the finished round unchanged when an action arrives after the end', () => {
    const beforeLate = runReplay(withActions(replay, replay.actions.slice(0, -1)));
    const { actions: _late, ...finished } = expected!;
    const { actions: _early, ...unchanged } = beforeLate;
    expect(unchanged).toEqual(finished);
  });

  it('rejects NaN and Infinity before serialization without a strike', () => {
    const base = replay.actions[8]!;
    const invalid = [NaN, Infinity, -Infinity].map((value, index) => ({
      ...base, actionId: `non-finite-${index}`,
      payload: { type: 'cosine', params: { a: -2, b: 0.5, c: value } },
    }));
    const result = runReplay(withActions(replay, invalid));
    expect(result.actions.every(({ accepted }) => !accepted)).toBe(true);
    expect(result).toMatchObject({ status: 'playing', strikes: 0, revision: 0 });
    expectReplayError(() => serializeReplay(withActions(replay, invalid)), 'NON_FINITE_NUMBER');
  });

  it('fails at the strike limit and ignores later shots', () => {
    const miss = replay.actions[0]!;
    const misses = [0, 1, 2, 3].map((revision) => ({ ...miss, actionId: `miss-${revision}`, revision, atMs: 1_000 * (revision + 1) }));
    const result = runReplay(withActions(replay, misses));
    expect(result).toMatchObject({ status: 'failed', reason: 'max-strikes', strikes: 3, revision: 3, endedAtMs: 3_000 });
    expect(result.actions.map(({ accepted }) => accepted)).toEqual([true, true, true, false]);
  });

  it('expires at the deadline and rejects a shot at or after it', () => {
    const hit = { ...replay.actions[8]!, revision: 0, atMs: replay.settings.durationMs };
    const result = runReplay(withActions(replay, [hit]));
    expect(result).toMatchObject({ status: 'failed', reason: 'expired', strikes: 0, endedAtMs: replay.settings.durationMs });
    expect(result.actions[0]!.accepted).toBe(false);
    expect(runReplay(withActions(replay, [], { endAtMs: replay.settings.durationMs + 5 })))
      .toMatchObject({ status: 'failed', reason: 'expired', scoreMs: replay.settings.durationMs });
  });
});

describe('Product Pool replay', () => {
  const { replay, expected } = FIXTURES['product-pool'];
  const unsolved = FIXTURES['product-pool-unsolved'];
  const initialBalls = generatePool(createPrng(deriveModuleSeed(replay.seed, replay.moduleId))).publicState.balls;

  it('records outcomes, pocket order and fixed-step counts for every action', () => {
    expect(outcomes(expected!)).toEqual({
      '0:neutral': [true, false, false],
      '1:during-playback': [false, false, false],
      '2:nan-angle': [false, false, false],
      '3:out-of-range': [false, false, false],
      '4:unknown-type': [false, false, false],
      '5:client-pots': [false, false, false],
      '6:other-module': [false, false, false],
      '7:two-pockets': [true, true, false],
      '8:two-pockets': [false, false, false],
      '9:stale': [false, false, false],
      '10:solve': [true, false, true],
      '11:after-end': [false, false, false],
    });
    const shots = expected!.actions.filter(({ accepted }) => accepted);
    expect(shots.map(({ pocketed }) => pocketed?.map(({ ballId }) => ballId))).toEqual([[], ['JB', 'RD'], ['IJ']]);
    const twoPockets = shots[1]!;
    expect(twoPockets.pocketed!.map(({ step }) => step)).toEqual([81, 154]);
    expect(twoPockets.steps).toBe(154);
    for (const { steps, pocketed } of shots) {
      expect(Number.isInteger(steps) && steps! > 0 && steps! <= MAX_SHOT_STEPS).toBe(true);
      expect(pocketed!.every(({ step }) => Number.isInteger(step) && step <= steps!)).toBe(true);
    }
    expect(expected).toMatchObject({
      status: 'solved', reason: 'completed', strikes: 1, revision: 3, scoreMs: 19_000, endedAtMs: 9_000,
    });
  });

  it('settles the table after valid shots that do not solve the module', () => {
    const [neutral, twoPockets] = unsolved.replay.actions;
    const afterNeutral = simulateShot(initialBalls, neutral!.payload as { angle: number; power: number }).balls;
    const afterTwoPockets = simulateShot(afterNeutral, twoPockets!.payload as { angle: number; power: number }).balls;
    const truncated = runReplay(withActions(unsolved.replay, [neutral!], { endAtMs: null }));

    expect(truncated).toMatchObject({ status: 'playing', strikes: 0, revision: 1 });
    expect(truncated.snapshot.modules[0]!.publicState).toMatchObject({ balls: afterNeutral, solved: false });
    expect(afterNeutral).not.toEqual(initialBalls);
    expect(unsolved.expected).toMatchObject({ status: 'failed', reason: 'expired', strikes: 1, revision: 2, scoreMs: 40_000 });
    expect(unsolved.expected!.snapshot.modules[0]!.publicState).toMatchObject({ balls: afterTwoPockets, solved: false });
    expect(afterTwoPockets.map(({ id }) => id)).not.toContain('RD');
    expect(afterTwoPockets.map(({ id }) => id)).toContain('JB');
  });

  it('keeps the private answer out of the public table state', () => {
    const module = expected!.snapshot.modules[0]!;
    expect(module.solution).toBe('IJ');
    expect(JSON.stringify(module.publicState)).not.toContain('"solution"');
  });

  it('rejects NaN and Infinity before serialization without a strike', () => {
    const base = replay.actions[0]!;
    const invalid = [{ angle: NaN, power: 0.5 }, { angle: 0, power: Infinity }, { angle: -Infinity, power: 0.5 }]
      .map((payload, index) => ({ ...base, actionId: `non-finite-${index}`, payload }));
    const result = runReplay(withActions(replay, invalid));
    expect(result.actions.every(({ accepted }) => !accepted)).toBe(true);
    expect(result).toMatchObject({ status: 'playing', strikes: 0, revision: 0 });
    expectReplayError(() => serializeReplay(withActions(replay, invalid)), 'NON_FINITE_NUMBER');
  });

  it('keeps the finished round unchanged when an action arrives after the end', () => {
    const beforeLate = runReplay(withActions(replay, replay.actions.slice(0, -1)));
    const { actions: _late, ...finished } = expected!;
    const { actions: _early, ...unchanged } = beforeLate;
    expect(unchanged).toEqual(finished);
  });
});

describe('replay envelope', () => {
  const { replay } = FIXTURES['function-shooter'];

  it.each([
    ['INVALID_JSON', () => parseReplay('{')],
    ['INVALID_FORMAT', () => readReplay({ ...replay, format: 'other' })],
    ['UNSUPPORTED_FORMAT_VERSION', () => readReplay({ ...replay, formatVersion: 2 })],
    ['UNKNOWN_MODULE', () => readReplay({ ...replay, moduleId: 'test-module' })],
    ['INVALID_FORMAT', () => readReplay({ ...replay, seed: '' })],
    ['INVALID_FORMAT', () => readReplay({ ...replay, startedAt: -1 })],
    ['INVALID_FORMAT', () => readReplay({ ...replay, startedAt: 1.5 })],
    ['INVALID_FORMAT', () => readReplay({ ...replay, endAtMs: '30000' })],
    ['INVALID_FORMAT', () => readReplay({ ...replay, actions: {} })],
    ['INVALID_FORMAT', () => readReplay({ ...replay, actions: [{ actionId: 'a', moduleId: 'function-shooter', revision: 0, atMs: 0 }] })],
    ['INVALID_FORMAT', () => readReplay({ ...replay, actions: [{ ...replay.actions[0], atMs: -5 }] })],
    ['INVALID_FORMAT', () => readReplay({ ...replay, settings: { ...replay.settings, mode: 'team' } })],
    ['NON_FINITE_NUMBER', () => serializeReplay({ ...replay, settings: { ...replay.settings, durationMs: Infinity } })],
    ['UNSUPPORTED_ENGINE_VERSION', () => runReplay({ ...replay, engineVersion: '0.9.0' })],
    ['INVALID_SETTINGS', () => runReplay({ ...replay, settings: { ...replay.settings, maxStrikes: 0 } })],
    ['INVALID_SETTINGS', () => runReplay({ ...replay, settings: { ...replay.settings, durationMs: NaN } })],
  ] as const)('raises %s', (code, run) => {
    expectReplayError(run, code);
  });

  it('serializes to the documented format', () => {
    const parsed = JSON.parse(serializeReplay(replay)) as Record<string, unknown>;
    expect(Object.keys(parsed)).toEqual([
      'format', 'formatVersion', 'engineVersion', 'sessionId', 'seed', 'moduleId', 'settings', 'startedAt', 'endAtMs', 'actions',
    ]);
    expect(parsed.format).toBe(REPLAY_FORMAT);
  });
});
