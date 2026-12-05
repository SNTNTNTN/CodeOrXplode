import { describe, expect, it } from 'vitest';
import { createEngine, createPrng, deriveModuleSeed, getManual, type EngineAction, type RoundSettings, type RoundState } from '../../src/index.js';
import { createIdeInspectionRound, getIdeInspectionManual, ideInspection } from './index.js';
import { createPuzzle, generatePuzzle, IDE_INSPECTION_ID, isOptionId, OPTION_IDS, readIdeInspectionState, type OptionId } from './rules.js';
import { TASKS } from './tasks.js';

const SETTINGS: RoundSettings = {
  durationMs: 60_000, maxStrikes: 3, strikePenaltyMs: 5_000, mode: 'solo', difficulty: 'easy',
};
const START = 1_000;

function action(round: RoundState, actionId: string, payload: unknown): EngineAction {
  const { sessionId, revision } = round.snapshot;
  return { sessionId, revision, moduleId: IDE_INSPECTION_ID, actionId, payload };
}

function startedRound(seed = 'g06') {
  const game = createIdeInspectionRound(seed, 'session-g06');
  const solution = game.initialRound.snapshot.modules[0]!.solution as OptionId;
  const wrong = OPTION_IDS.find((id) => id !== solution)!;
  return { game, solution, wrong, round: game.start(START, SETTINGS) };
}

describe('IDE Inspection task bank', () => {
  it('has unique ids and four distinct replacements with the fix kept out of the distractors', () => {
    expect(new Set(TASKS.map(({ id }) => id)).size).toBe(TASKS.length);
    expect(TASKS.length).toBeGreaterThanOrEqual(10);
    for (const task of TASKS) {
      const options = [task.fix, ...task.distractors];
      expect(new Set(options).size, task.id).toBe(OPTION_IDS.length);
      expect(task.distractors, task.id).not.toContain(task.fix);
      expect(options.every((code) => code.trim().length > 0), task.id).toBe(true);
    }
  });

  it('highlights a line that contains the replaced code', () => {
    for (const task of TASKS) {
      expect(task.code[task.line], task.id).toContain(task.target);
      expect(task.finding.trim(), task.id).not.toBe('');
    }
  });
});

describe('IDE Inspection generation', () => {
  it('reproduces the task and option order for the same seed and engine version', () => {
    const engine = createEngine([ideInspection]);
    const sameVersion = createEngine([ideInspection], engine.engineVersion);
    for (let index = 0; index < 100; index++) {
      const seed = `g06-${index}`;
      expect(sameVersion.generate(IDE_INSPECTION_ID, seed)).toEqual(engine.generate(IDE_INSPECTION_ID, seed));
    }
  });

  it('derives the puzzle from the versioned module seed', () => {
    const seed = 'versioned';
    const expected = generatePuzzle(createPrng(deriveModuleSeed(seed, IDE_INSPECTION_ID, '1.0.0')));
    expect(createEngine([ideInspection], '1.0.0').generate(IDE_INSPECTION_ID, seed)).toMatchObject(expected);
    const versions = new Set(Array.from({ length: 20 }, (_, index) =>
      JSON.stringify(createEngine([ideInspection], `2.0.${index}`).generate(IDE_INSPECTION_ID, seed).publicState)));
    expect(versions.size).toBeGreaterThan(1);
  });

  it('covers every task and places the fix in every option slot across seeds', () => {
    const engine = createEngine([ideInspection]);
    const findings = new Set<string>();
    const solutions = new Set<unknown>();
    for (let index = 0; index < 500; index++) {
      const { publicState, solution } = engine.generate(IDE_INSPECTION_ID, `coverage-${index}`);
      findings.add(readIdeInspectionState(publicState)!.finding);
      solutions.add(solution);
    }
    expect(findings.size).toBe(TASKS.length);
    expect(solutions).toEqual(new Set(OPTION_IDS));
  });

  it.each(TASKS.map((task) => [task.id, task] as const))('accepts exactly one option for %s', (_id, task) => {
    for (let index = 0; index < 24; index++) {
      const { publicState, solution } = createPuzzle(task, createPrng(`${task.id}-${index}`));
      const accepted = OPTION_IDS.filter((id) => ideInspection.validate(publicState, solution, id));
      expect(accepted).toEqual([solution]);
      expect(publicState.options.find(({ id }) => id === solution)!.code).toBe(task.fix);
      expect(publicState.options.map(({ code }) => code).sort()).toEqual([task.fix, ...task.distractors].sort());
    }
  });
});

describe('IDE Inspection validation', () => {
  const { publicState, solution } = createPuzzle(TASKS[0]!, createPrng('validation'));

  it('admits only the four option ids as attempts', () => {
    expect(OPTION_IDS.every(isOptionId)).toBe(true);
    for (const payload of ['e', 'A', '', 0, 1, null, undefined, {}, ['a'], { id: 'a' }, NaN]) {
      expect(ideInspection.validateAttempt!(payload)).toBe(false);
    }
  });

  it('rejects a wrong option, a solved module and a malformed state', () => {
    const wrong = OPTION_IDS.find((id) => id !== solution)!;
    expect(ideInspection.validate(publicState, solution, wrong)).toBe(false);
    expect(ideInspection.validate({ ...publicState, solved: true }, solution, solution)).toBe(false);
    expect(ideInspection.validate({ ...publicState, options: [] }, solution, solution)).toBe(false);
    expect(ideInspection.validate({ ...publicState, line: 99 }, solution, solution)).toBe(false);
    expect(ideInspection.validate(null, solution, solution)).toBe(false);
  });

  it('marks the module solved without changing the rest of the public state', () => {
    const solved = ideInspection.reduceAction(publicState, solution);
    expect(solved).toEqual({ ...publicState, solved: true });
    expect(ideInspection.isSolved!(solved)).toBe(true);
    expect(ideInspection.isSolved!(publicState)).toBe(false);
  });
});

describe('IDE Inspection public projection', () => {
  it('exposes the puzzle without the private solution or task id', () => {
    const engine = createEngine([ideInspection]);
    const instance = engine.generate(IDE_INSPECTION_ID, 'public');
    const projection = engine.getPublicState({
      sessionId: 'session', revision: 0, engineVersion: engine.engineVersion, modules: [instance],
    });
    const [module] = projection.modules;
    expect(module).toEqual({ moduleId: IDE_INSPECTION_ID, publicState: instance.publicState });
    expect(Object.keys(module!.publicState as object).sort())
      .toEqual(['code', 'finding', 'language', 'line', 'options', 'solved', 'target']);
    const serialized = JSON.stringify(projection);
    expect(serialized).not.toContain('solution');
    for (const task of TASKS) expect(serialized).not.toContain(task.id);
    for (const option of readIdeInspectionState(module!.publicState)!.options) {
      expect(Object.keys(option).sort()).toEqual(['code', 'id']);
    }
  });
});

describe('IDE Inspection round', () => {
  it('ignores an invalid action without a strike or revision change', () => {
    const { game, round } = startedRound();
    for (const [index, payload] of ['e', 3, null, { id: 'a' }].entries()) {
      const result = game.choose(round, action(round, `invalid-${index}`, payload), START + 10);
      expect(result.outcome).toBe('rejected');
      expect(result.round.strikes).toBe(0);
      expect(result.round.snapshot.revision).toBe(round.snapshot.revision);
    }
  });

  it('adds exactly one strike for a valid wrong choice and keeps the puzzle unsolved', () => {
    const { game, round, wrong } = startedRound();
    const result = game.choose(round, action(round, 'wrong', wrong), START + 10);
    expect(result.outcome).toBe('strike');
    expect(result.round.strikes).toBe(1);
    expect(result.round.status).toBe('playing');
    expect(result.round.snapshot.revision).toBe(round.snapshot.revision + 1);
    expect(game.getPublicState(result.round)).toEqual(game.getPublicState(round));
  });

  it('does not count a repeated action id twice', () => {
    const { game, round, wrong, solution } = startedRound();
    const first = game.choose(round, action(round, 'repeat', wrong), START + 10);
    const replayed = game.choose(first.round, action(first.round, 'repeat', wrong), START + 20);
    expect(replayed.outcome).toBe('rejected');
    expect(replayed.round.strikes).toBe(1);
    const replayedCorrect = game.choose(first.round, action(first.round, 'repeat', solution), START + 30);
    expect(replayedCorrect.outcome).toBe('rejected');
    expect(replayedCorrect.round.status).toBe('playing');
  });

  it('rejects a stale revision', () => {
    const { game, round, wrong, solution } = startedRound();
    const first = game.choose(round, action(round, 'first', wrong), START + 10);
    const stale = game.choose(first.round, action(round, 'stale', solution), START + 20);
    expect(stale.outcome).toBe('rejected');
    expect(stale.round.status).toBe('playing');
  });

  it('solves the round on the correct choice and scores with the strike penalty', () => {
    const { game, round, wrong, solution } = startedRound();
    const missed = game.choose(round, action(round, 'wrong', wrong), START + 4_000);
    const solved = game.choose(missed.round, action(missed.round, 'right', solution), START + 9_000);
    expect(solved.outcome).toBe('solved');
    expect(solved.round).toMatchObject({ status: 'solved', reason: 'completed', strikes: 1, scoreMs: 14_000 });
    expect(game.getPublicState(solved.round)?.solved).toBe(true);
    const after = game.choose(solved.round, action(solved.round, 'after', wrong), START + 9_500);
    expect(after).toEqual({ round: solved.round, outcome: 'rejected' });
  });

  it('fails the round at the strike limit', () => {
    const { game, wrong, round: started } = startedRound();
    let round = started;
    for (let index = 0; index < SETTINGS.maxStrikes; index++) {
      round = game.choose(round, action(round, `wrong-${index}`, wrong), START + 10 + index).round;
    }
    expect(round).toMatchObject({ status: 'failed', reason: 'max-strikes', strikes: SETTINGS.maxStrikes });
  });

  it('expires at the deadline without accepting the late choice', () => {
    const { game, round, solution } = startedRound();
    const late = game.choose(round, action(round, 'late', solution), START + SETTINGS.durationMs);
    expect(late.outcome).toBe('rejected');
    expect(late.round).toMatchObject({ status: 'failed', reason: 'expired', strikes: 0 });
  });
});

describe('IDE Inspection manual', () => {
  it('returns a public manual entry for every difficulty', () => {
    for (const difficulty of ['easy', 'medium', 'hard'] as const) {
      const entry = getIdeInspectionManual(difficulty);
      expect(entry).toMatchObject({ moduleId: IDE_INSPECTION_ID, difficulty, title: 'IDE Inspection' });
      expect(entry.rules.length).toBeGreaterThan(0);
      expect(entry.visibleInformation.length).toBeGreaterThan(0);
    }
  });

  it('explains the reasoning without quoting any replacement', () => {
    const text = JSON.stringify(getIdeInspectionManual('easy'));
    for (const task of TASKS) {
      for (const code of [task.fix, ...task.distractors]) expect(text, task.id).not.toContain(code);
    }
  });

  it('stays out of the shared manual catalogue until the team registers it', () => {
    expect(() => getManual('easy', [IDE_INSPECTION_ID])).toThrow(RangeError);
  });
});
