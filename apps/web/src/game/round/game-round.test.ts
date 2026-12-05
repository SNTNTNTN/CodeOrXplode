import { generate } from '@codeorxplode/game-engine';
import { describe, expect, it } from 'vitest';
import {
  TEST_ROUND_SETTINGS,
  createGameRound,
  detectRoundCue,
  formatRemainingTime,
  getGameRoundView,
  getPublicModuleStates,
  placeModules,
  startGameRound,
  submitModuleAction,
  tickGameRound,
} from './game-round.js';
import { TWO_MODULE_IDS, solutionFor, twoModuleEngine, wrongAnswerFor } from './test-engine.js';

const SEED = 'f04-seed';
const SESSION_ID = 'local-f04';

function startTestModuleRound() {
  return startGameRound(createGameRound({ sessionId: SESSION_ID, seed: SEED, moduleIds: ['test-module'] }), 1_000);
}

function startTwoModuleRound() {
  return startGameRound(createGameRound({ sessionId: SESSION_ID, seed: SEED, moduleIds: TWO_MODULE_IDS, engine: twoModuleEngine }), 1_000);
}

describe('createGameRound', () => {
  it('builds a waiting round from the real engine registry and skips unknown modules', () => {
    const round = createGameRound({ sessionId: SESSION_ID, seed: SEED, moduleIds: ['test-module', 'not-registered'] });

    expect(round.state.status).toBe('waiting');
    expect(round.state.snapshot.modules.map((module) => module.moduleId)).toEqual(['test-module']);
    expect(round.placements).toEqual([{ instanceId: 'front:0', moduleId: 'test-module', face: 'front', slot: 0 }]);
  });

  it('is deterministic for the same seed', () => {
    const first = createGameRound({ sessionId: SESSION_ID, seed: SEED, moduleIds: TWO_MODULE_IDS, engine: twoModuleEngine });
    const second = createGameRound({ sessionId: SESSION_ID, seed: SEED, moduleIds: TWO_MODULE_IDS, engine: twoModuleEngine });

    expect(second.state.snapshot).toEqual(first.state.snapshot);
    expect(second.placements).toEqual(first.placements);
  });

  it('fails when no module can be generated', () => {
    expect(() => createGameRound({ sessionId: SESSION_ID, seed: SEED, moduleIds: ['not-registered'] })).toThrow('No playable modules');
  });

  it('exposes only public module state', () => {
    const states = getPublicModuleStates(startTestModuleRound());

    expect(states).toEqual({ 'test-module': { solved: false } });
    expect(JSON.stringify(states)).not.toContain('solution');
  });
});

describe('placeModules', () => {
  it('uses the engine layout once enough distinct modules exist', () => {
    const placements = placeModules(SEED, ['a', 'b', 'c', 'd']);

    expect(placements).toHaveLength(4);
    expect(new Set(placements.map((placement) => placement.moduleId))).toEqual(new Set(['a', 'b', 'c', 'd']));
  });

  it('places small module sets on the front face', () => {
    expect(placeModules(SEED, ['a', 'b'])).toEqual([
      { instanceId: 'front:0', moduleId: 'a', face: 'front', slot: 0 },
      { instanceId: 'front:1', moduleId: 'b', face: 'front', slot: 1 },
    ]);
  });
});

describe('test round from start to finish', () => {
  it('runs a full round with a strike and a solve', () => {
    const solution = generate('test-module', SEED).solution as number;
    const started = startTestModuleRound();
    expect(getGameRoundView(started, 1_000)).toMatchObject({ status: 'playing', remainingMs: TEST_ROUND_SETTINGS.durationMs, strikes: 0, solvedCount: 0, totalCount: 1 });

    const struck = submitModuleAction(started, { moduleId: 'test-module', payload: wrongAnswerFor(solution), now: 2_000 });
    expect(getGameRoundView(struck, 2_000)).toMatchObject({ status: 'playing', strikes: 1, solvedCount: 0 });

    const solved = submitModuleAction(struck, { moduleId: 'test-module', payload: solution, now: 3_000 });
    expect(getGameRoundView(solved, 3_000)).toMatchObject({
      status: 'solved',
      reason: 'completed',
      strikes: 1,
      solvedCount: 1,
      scoreMs: 2_000 + TEST_ROUND_SETTINGS.strikePenaltyMs,
    });
  });

  it('fails after the maximum number of strikes', () => {
    const solution = generate('test-module', SEED).solution as number;
    let round = startTestModuleRound();
    for (let attempt = 1; attempt <= TEST_ROUND_SETTINGS.maxStrikes; attempt += 1) {
      round = submitModuleAction(round, { moduleId: 'test-module', payload: wrongAnswerFor(solution), now: 1_000 + attempt });
    }

    expect(getGameRoundView(round, 2_000)).toMatchObject({ status: 'failed', reason: 'max-strikes', strikes: TEST_ROUND_SETTINGS.maxStrikes });
  });

  it('fails when the timer expires', () => {
    const expired = tickGameRound(startTestModuleRound(), 1_000 + TEST_ROUND_SETTINGS.durationMs);

    expect(getGameRoundView(expired, 1_000 + TEST_ROUND_SETTINGS.durationMs + 5_000)).toMatchObject({ status: 'failed', reason: 'expired', remainingMs: 0 });
  });

  it('ignores actions once the round is over', () => {
    const solution = generate('test-module', SEED).solution as number;
    const finished = submitModuleAction(startTestModuleRound(), { moduleId: 'test-module', payload: solution, now: 2_000 });

    expect(submitModuleAction(finished, { moduleId: 'test-module', payload: 0, now: 2_500 })).toBe(finished);
  });
});

describe('round state across module switches', () => {
  it('keeps counting down from the original deadline after actions and ticks', () => {
    const round = startTwoModuleRound();
    const alphaSolution = solutionFor(twoModuleEngine, 'alpha', SEED);
    const afterAction = submitModuleAction(round, { moduleId: 'alpha', payload: wrongAnswerFor(alphaSolution), now: 61_000 });
    const afterTick = tickGameRound(afterAction, 121_000);

    expect(getGameRoundView(afterAction, 61_000).remainingMs).toBe(TEST_ROUND_SETTINGS.durationMs - 60_000);
    expect(getGameRoundView(afterTick, 121_000).remainingMs).toBe(TEST_ROUND_SETTINGS.durationMs - 120_000);
  });

  it('keeps solved progress of one module while another module is played', () => {
    const alphaSolution = solutionFor(twoModuleEngine, 'alpha', SEED);
    const betaSolution = solutionFor(twoModuleEngine, 'beta', SEED);
    const alphaSolved = submitModuleAction(startTwoModuleRound(), { moduleId: 'alpha', payload: alphaSolution, now: 2_000 });
    const betaMissed = submitModuleAction(alphaSolved, { moduleId: 'beta', payload: wrongAnswerFor(betaSolution), now: 3_000 });

    expect(getPublicModuleStates(betaMissed)).toEqual({ alpha: { solved: true }, beta: { solved: false } });
    expect(getGameRoundView(betaMissed, 3_000)).toMatchObject({ status: 'playing', solvedCount: 1, totalCount: 2, strikes: 1 });
  });

  it('does not count a duplicate solve of the same module twice', () => {
    const alphaSolution = solutionFor(twoModuleEngine, 'alpha', SEED);
    const solvedOnce = submitModuleAction(startTwoModuleRound(), { moduleId: 'alpha', payload: alphaSolution, now: 2_000 });
    const solvedAgain = submitModuleAction(solvedOnce, { moduleId: 'alpha', payload: alphaSolution, now: 2_100 });

    expect(solvedAgain).toBe(solvedOnce);
    expect(getGameRoundView(solvedAgain, 2_100)).toMatchObject({ solvedCount: 1, strikes: 0 });
  });

  it('gives every submitted action a unique id', () => {
    const betaSolution = solutionFor(twoModuleEngine, 'beta', SEED);
    const first = submitModuleAction(startTwoModuleRound(), { moduleId: 'beta', payload: wrongAnswerFor(betaSolution), now: 2_000 });
    const second = submitModuleAction(first, { moduleId: 'beta', payload: wrongAnswerFor(betaSolution), now: 2_100 });

    expect(second.state.actionIds).toEqual([`${SESSION_ID}:1`, `${SESSION_ID}:2`]);
  });

  it('does not create an action id for rejected payloads', () => {
    const round = startTwoModuleRound();

    expect(submitModuleAction(round, { moduleId: 'beta', payload: 'not-a-digit', now: 2_000 })).toBe(round);
  });
});

describe('detectRoundCue', () => {
  it('maps round transitions to sound cues', () => {
    const alphaSolution = solutionFor(twoModuleEngine, 'alpha', SEED);
    const betaSolution = solutionFor(twoModuleEngine, 'beta', SEED);
    const started = startTwoModuleRound();
    const struck = submitModuleAction(started, { moduleId: 'alpha', payload: wrongAnswerFor(alphaSolution), now: 2_000 });
    const solved = submitModuleAction(struck, { moduleId: 'alpha', payload: alphaSolution, now: 3_000 });
    const won = submitModuleAction(solved, { moduleId: 'beta', payload: betaSolution, now: 4_000 });
    const lost = tickGameRound(started, 1_000 + TEST_ROUND_SETTINGS.durationMs);

    expect(detectRoundCue(started, started)).toBeNull();
    expect(detectRoundCue(started, struck)).toBe('strike');
    expect(detectRoundCue(struck, solved)).toBe('solved');
    expect(detectRoundCue(solved, won)).toBe('win');
    expect(detectRoundCue(started, lost)).toBe('loss');
    expect(detectRoundCue(started, tickGameRound(started, 1_500))).toBeNull();
  });
});

describe('formatRemainingTime', () => {
  it('formats milliseconds as minutes and seconds rounded up', () => {
    expect(formatRemainingTime(300_000)).toBe('05:00');
    expect(formatRemainingTime(61_001)).toBe('01:02');
    expect(formatRemainingTime(0)).toBe('00:00');
    expect(formatRemainingTime(-5)).toBe('00:00');
  });
});
