import { describe, expect, it } from 'vitest';
import { createEngine, createRound, generate as engineGenerate, getManual } from '../../src/index.js';
import rawQuestions from './questions.json' with { type: 'json' };
import { QUESTION_BANK } from './bank.js';
import { techQuestions } from './definition.js';
import {
  checkAnswer, generateTechQuestions, loadQuestionBank, readTechQuestionsView, TECH_QUESTIONS_CONFIG, TECH_QUESTIONS_ID,
  toClientView, validateAnswer, validateBank, type BankQuestion, type TechQuestionsModule,
} from './rules.js';

const SEEDS = Array.from({ length: 1000 }, (_, index) => `seed-${index}-${(index * 2654435761) >>> 0}`);
const SETTINGS = { durationMs: 60_000, maxStrikes: 3, strikePenaltyMs: 0, mode: 'solo', difficulty: 'easy' } as const;

function correctOption(module: TechQuestionsModule) {
  const question = module.questions[module.currentIndex]!;
  return { questionId: question.id, optionId: module.answers[question.id]! };
}

function wrongOption(module: TechQuestionsModule) {
  const question = module.questions[module.currentIndex]!;
  const optionId = question.options.find(({ id }) => id !== module.answers[question.id])!.id;
  return { questionId: question.id, optionId };
}

function solveAll(module: TechQuestionsModule): TechQuestionsModule {
  let current = module;
  while (current.currentIndex < current.questions.length) {
    const { questionId, optionId } = correctOption(current);
    current = checkAnswer(current, questionId, optionId).module;
  }
  return current;
}

function withBank(mutate: (bank: BankQuestion[]) => void): unknown {
  const bank = structuredClone(rawQuestions) as unknown as BankQuestion[];
  mutate(bank);
  return bank;
}

describe('validateBank', () => {
  it('accepts questions.json', () => {
    expect(validateBank(rawQuestions)).toEqual([]);
    expect(QUESTION_BANK.length).toBeGreaterThanOrEqual(TECH_QUESTIONS_CONFIG.questionsPerModule);
  });

  it('has exactly one matching option, the answer, in every "which string matches" question', () => {
    const regexQuestions = QUESTION_BANK.filter(({ text, code }) => text === 'Which string matches this regex?' && code !== undefined);
    expect(regexQuestions.length).toBeGreaterThan(0);
    for (const { id, code, options, answerId } of regexQuestions) {
      const pattern = new RegExp(code!);
      const matching = options.filter(({ text }) => pattern.test(text)).map((option) => option.id);
      expect(matching, id).toEqual([answerId]);
    }
  });

  it('reports duplicate ids', () => {
    const errors = validateBank(withBank((bank) => { bank[1] = { ...bank[1]!, id: bank[0]!.id }; }));
    expect(errors.some((error) => error.includes('duplicate id'))).toBe(true);
  });

  it('reports an answerId that is not among the options', () => {
    const errors = validateBank(withBank((bank) => { bank[0] = { ...bank[0]!, answerId: 'z' }; }));
    expect(errors.some((error) => error.includes('answerId "z"'))).toBe(true);
  });

  it('reports a question without exactly four options', () => {
    const errors = validateBank(withBank((bank) => { bank[0] = { ...bank[0]!, options: bank[0]!.options.slice(0, 3) }; }));
    expect(errors.some((error) => error.includes('exactly 4 options'))).toBe(true);
  });

  it('reports an unknown category', () => {
    const errors = validateBank(withBank((bank) => {
      bank[0] = { ...bank[0]!, category: 'poetry' as BankQuestion['category'] };
    }));
    expect(errors.some((error) => error.includes('unknown category "poetry"'))).toBe(true);
  });

  it('rejects a bank that is not an array and refuses to load an invalid bank', () => {
    expect(validateBank({})).toHaveLength(1);
    expect(() => loadQuestionBank([{ id: 'x' }])).toThrow(/Invalid tech question bank/);
  });
});

describe('generateTechQuestions', () => {
  it('draws distinct questions with exactly one correct option over 1000 seeds', () => {
    for (const seed of SEEDS) {
      const module = generateTechQuestions(seed, QUESTION_BANK);
      const ids = module.questions.map(({ id }) => id);
      expect(new Set(ids).size).toBe(TECH_QUESTIONS_CONFIG.questionsPerModule);
      expect(module.currentIndex).toBe(0);
      for (const question of module.questions) {
        const source = QUESTION_BANK.find(({ id }) => id === question.id)!;
        expect(module.answers[question.id]).toBe(source.answerId);
        expect(question.options).toHaveLength(4);
        expect(question.options.filter(({ id }) => id === source.answerId)).toHaveLength(1);
        expect([...question.options].sort((a, b) => a.id.localeCompare(b.id))).toEqual(source.options);
      }
    }
  });

  it('returns an identical module for the same seed and differs across seeds', () => {
    const modules = SEEDS.slice(0, 50).map((seed) => generateTechQuestions(seed, QUESTION_BANK));
    SEEDS.slice(0, 50).forEach((seed, index) => {
      expect(generateTechQuestions(seed, QUESTION_BANK)).toEqual(modules[index]);
    });
    expect(new Set(modules.map((module) => JSON.stringify(module))).size).toBeGreaterThan(40);
  });

  it('shuffles answer positions', () => {
    const positions = new Set(SEEDS.slice(0, 200).flatMap((seed) => {
      const module = generateTechQuestions(seed, QUESTION_BANK);
      return module.questions.map((question) => question.options.findIndex(({ id }) => id === module.answers[question.id]));
    }));
    expect(positions).toEqual(new Set([0, 1, 2, 3]));
  });

  it('refuses to draw more questions than the bank holds', () => {
    expect(() => generateTechQuestions('x', QUESTION_BANK.slice(0, 2))).toThrow(RangeError);
  });
});

describe('toClientView', () => {
  it('never exposes answers over 1000 seeds and through a full solve', () => {
    for (const seed of SEEDS) {
      let module = generateTechQuestions(seed, QUESTION_BANK);
      const views = [toClientView(module)];
      while (module.currentIndex < module.questions.length) {
        const { questionId, optionId } = correctOption(module);
        module = checkAnswer(module, questionId, optionId).module;
        views.push(toClientView(module));
      }
      for (const view of views) {
        const json = JSON.stringify(view);
        expect(json).not.toContain('answerId');
        expect(json).not.toContain('answers');
        expect(readTechQuestionsView(view)).toBeDefined();
      }
    }
  });

  it('shows only the current question', () => {
    const module = generateTechQuestions('view', QUESTION_BANK);
    const view = toClientView(module);
    expect(view.question?.id).toBe(module.questions[0]!.id);
    expect(JSON.stringify(view)).not.toContain(module.questions[1]!.text);
    expect(toClientView(solveAll(module))).toMatchObject({ solved: true, question: null, currentIndex: 3 });
  });
});

describe('checkAnswer', () => {
  it('keeps the question on a wrong answer, advances on a correct one and solves on the last', () => {
    let module = generateTechQuestions('flow', QUESTION_BANK);
    const wrong = wrongOption(module);
    const miss = checkAnswer(module, wrong.questionId, wrong.optionId);
    expect(miss).toMatchObject({ correct: false, solved: false });
    expect(miss.module.currentIndex).toBe(0);

    for (let index = 0; index < 3; index++) {
      const { questionId, optionId } = correctOption(module);
      const hit = checkAnswer(module, questionId, optionId);
      expect(hit.correct).toBe(true);
      expect(hit.module.currentIndex).toBe(index + 1);
      expect(hit.solved).toBe(index === 2);
      module = hit.module;
    }
  });
});

describe('validateAnswer', () => {
  const module = generateTechQuestions('validate', QUESTION_BANK);
  const current = correctOption(module);

  it('accepts the current question with a known option', () => {
    expect(validateAnswer(module, current)).toBe('ok');
    expect(validateAnswer(module, wrongOption(module))).toBe('ok');
  });

  it('rejects a stale question', () => {
    const advanced = checkAnswer(module, current.questionId, current.optionId).module;
    expect(validateAnswer(advanced, current)).toBe('stale-question');
    expect(validateAnswer(module, { questionId: module.questions[1]!.id, optionId: 'a' })).toBe('stale-question');
  });

  it('rejects an unknown option', () => {
    expect(validateAnswer(module, { questionId: current.questionId, optionId: 'z' })).toBe('unknown-option');
  });

  it('rejects a solved module', () => {
    expect(validateAnswer(solveAll(module), current)).toBe('already-solved');
  });

  it('rejects a malformed payload', () => {
    for (const payload of [null, 'a', 3, {}, { questionId: current.questionId }, { questionId: '', optionId: 'a' }]) {
      expect(validateAnswer(module, payload)).toBe('invalid-payload');
    }
    expect(() => checkAnswer(module, current.questionId, 'z')).toThrow(RangeError);
  });
});

describe('engine integration', () => {
  const engine = createEngine([techQuestions]);

  function startRound(seed: string) {
    const instance = engine.generate(TECH_QUESTIONS_ID, seed);
    const round = engine.reduceRound(
      createRound({ sessionId: 's', engineVersion: engine.engineVersion, revision: 0, modules: [instance] }),
      { type: 'start', now: 0, settings: SETTINGS },
    );
    return { round, module: instance.solution as unknown as TechQuestionsModule };
  }

  it('is registered with a manual entry and keeps answers out of the public state', () => {
    const instance = engineGenerate(TECH_QUESTIONS_ID, 'registered');
    expect(JSON.stringify(instance.publicState)).not.toMatch(/answerId|answers/);
    expect(getManual('easy', [TECH_QUESTIONS_ID])[0]?.title).toBe('Tech Questions');
  });

  it('strikes on a wrong answer, rejects invalid answers and solves after three correct answers', () => {
    let { round, module } = startRound('round');
    let actionNumber = 0;
    const act = (payload: unknown) => {
      round = engine.reduceRound(round, {
        type: 'action', now: ++actionNumber,
        action: { sessionId: 's', revision: round.snapshot.revision, moduleId: TECH_QUESTIONS_ID, actionId: `a${actionNumber}`, payload },
      });
    };

    act(wrongOption(module));
    expect(round.strikes).toBe(1);
    expect(round.snapshot.revision).toBe(1);

    act({ questionId: correctOption(module).questionId, optionId: 'z' });
    act({ questionId: module.questions[2]!.id, optionId: 'a' });
    act('a');
    expect(round.snapshot.revision).toBe(1);

    for (let index = 0; index < 3; index++) {
      act(correctOption({ ...module, currentIndex: index }));
    }
    expect(round.strikes).toBe(1);
    expect(round.status).toBe('solved');
    expect(readTechQuestionsView(round.snapshot.modules[0]!.publicState)?.solved).toBe(true);
  });
});
