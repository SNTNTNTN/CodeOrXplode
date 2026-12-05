import { describe, expect, it } from 'vitest';
import { createEngine, createRound, ENGINE_VERSION, generate, reduceAction, reduceRound } from './index.js';
import type { EngineAction, RoundSettings } from './index.js';

const settings: RoundSettings = {
  durationMs: 100, maxStrikes: 2, strikePenaltyMs: 25, mode: 'duo', difficulty: 'hard',
};

function fixture() {
  const module = generate('test-module', 'round-seed');
  const hit = module.solution as number;
  const miss = (hit + 1) % 10;
  const waiting = createRound({ sessionId: 'round', engineVersion: ENGINE_VERSION, revision: 0, modules: [module] });
  const start = (configuration = settings) => reduceRound(waiting, { type: 'start', now: 10, settings: configuration });
  const attempt = (payload: unknown, options: Partial<EngineAction> = {}) => ({
    sessionId: 'round', moduleId: module.moduleId, revision: 0, actionId: 'a', payload, ...options,
  });
  return { waiting, start, attempt, hit, miss };
}

describe('round lifecycle', () => {
  it('starts only from waiting and snapshots the category and settings', () => {
    const { waiting, start } = fixture();
    const configuration = { ...settings };
    expect(waiting.status).toBe('waiting');
    expect(reduceRound(waiting, { type: 'tick', now: 500 })).toBe(waiting);
    const playing = start(configuration);
    Object.assign(configuration, { durationMs: 1, strikePenaltyMs: 99, mode: 'solo', difficulty: 'easy' });
    expect(playing).toMatchObject({ status: 'playing', startedAt: 10, deadline: 110, settings });
    expect(reduceRound(playing, { type: 'start', now: 30, settings: configuration })).toBe(playing);
  });

  it('expires at the exact deadline before applying even a correct action', () => {
    const { start, attempt, hit } = fixture();
    const playing = start();
    const expired = reduceRound(playing, { type: 'action', now: 110, action: attempt(hit) });
    expect(expired).toMatchObject({
      status: 'failed', reason: 'expired', endedAt: 110, scoreMs: 100, snapshot: { revision: 0 },
    });
    expect(reduceRound(playing, { type: 'tick', now: 200 })).toEqual(expired);
    expect(reduceRound(expired, { type: 'tick', now: 200 })).toBe(expired);
  });

  it('charges misses once and ends exactly once at the strike limit', () => {
    const { start, attempt, hit, miss } = fixture();
    const playing = start();
    const first = reduceRound(playing, { type: 'action', now: 20, action: attempt(miss) });
    expect(first).toMatchObject({ status: 'playing', strikes: 1, snapshot: { revision: 1 } });
    const duplicate = reduceRound(first, { type: 'action', now: 21, action: attempt(miss, { revision: 1 }) });
    expect(duplicate).toBe(first);
    const failed = reduceRound(first, {
      type: 'action', now: 40, action: attempt(miss, { revision: 1, actionId: 'b' }),
    });
    expect(failed).toMatchObject({
      status: 'failed', reason: 'max-strikes', endedAt: 40, strikes: 2, scoreMs: 80,
    });
    expect(reduceRound(failed, {
      type: 'action', now: 41, action: attempt(hit, { revision: 2, actionId: 'c' }),
    })).toBe(failed);
  });

  it('validates identity and payload and derives outcome and score from the engine', () => {
    const { start, attempt, hit, miss } = fixture();
    const playing = start();
    const malformed = attempt({ hit: true, solved: true, scoreMs: 0 });
    expect(reduceRound(playing, { type: 'action', now: 15, action: malformed })).toBe(playing);
    expect(reduceRound(playing, {
      type: 'action', now: 16, action: attempt(hit, { sessionId: 'another-round' }),
    })).toBe(playing);
    const first = reduceRound(playing, { type: 'action', now: 20, action: attempt(miss) });
    const action = { ...attempt(hit, { revision: 1, actionId: 'b' }), hit: false, solved: false, scoreMs: 0 };
    const solved = reduceRound(first, { type: 'action', now: 50, action });
    expect(solved).toMatchObject({
      status: 'solved', reason: 'completed', scoreMs: 65, strikes: 1,
      snapshot: { revision: 2, modules: [{ publicState: { solved: true } }] },
    });
    expect(reduceRound(solved, { type: 'action', now: 60, action })).toBe(solved);
  });

  it('rejects invalid settings and ignores events that move time backward', () => {
    const { start, attempt, hit } = fixture();
    expect(() => start({ ...settings, maxStrikes: 0 })).toThrow(RangeError);
    const playing = start();
    const advanced = reduceRound(playing, { type: 'tick', now: 30 });
    expect(reduceRound(advanced, { type: 'action', now: 29, action: attempt(hit) })).toBe(advanced);
    expect(reduceRound(advanced, { type: 'tick', now: Number.NaN })).toBe(advanced);
  });

  it('waits for the module to explicitly report completion after intermediate moves', () => {
    const progressModule = {
      moduleId: 'progress',
      generate: () => ({ publicState: 0, solution: null }),
      validate: () => true,
      reduceAction: (state: unknown) => Number(state) + 1,
    };
    const withoutCompletion = createEngine([progressModule]);
    const withCompletion = createEngine([{ ...progressModule, isSolved: (state) => state === 2 }]);
    const waiting = createRound({
      sessionId: 'round', engineVersion: ENGINE_VERSION, revision: 0,
      modules: [withCompletion.generate('progress', 'round-seed')],
    });
    const playing = withCompletion.reduceRound(waiting, { type: 'start', now: 10, settings });
    const action = { sessionId: 'round', moduleId: 'progress', revision: 0, actionId: 'a' };
    const firstMove = { type: 'action' as const, now: 20, action };
    expect(withoutCompletion.reduceRound(playing, firstMove)).toMatchObject({
      status: 'playing', solvedModuleIds: [], snapshot: { revision: 1 },
    });
    const progress = withCompletion.reduceRound(playing, firstMove);
    expect(progress).toMatchObject({ status: 'playing', solvedModuleIds: [] });
    expect(withCompletion.reduceRound(progress, {
      type: 'action', now: 21, action: { ...action, revision: 1, actionId: 'b' },
    })).toMatchObject({ status: 'solved', solvedModuleIds: ['progress'] });
  });

  it('recognizes modules already solved in the initial engine snapshot', () => {
    const { waiting, attempt, hit } = fixture();
    const completed = reduceAction(waiting.snapshot, attempt(hit));
    const round = reduceRound(createRound(completed), { type: 'start', now: 10, settings });
    expect(round).toMatchObject({
      status: 'solved', reason: 'completed', solvedModuleIds: ['test-module'], scoreMs: 0, endedAt: 10,
    });
  });
});
