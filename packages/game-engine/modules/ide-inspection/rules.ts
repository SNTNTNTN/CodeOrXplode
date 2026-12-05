import { LANGUAGES, TASKS, type InspectionTask, type Language } from './tasks.js';

export const IDE_INSPECTION_ID = 'ide-inspection';
export const OPTION_IDS = ['a', 'b', 'c', 'd'] as const;

export type OptionId = (typeof OPTION_IDS)[number];

export type InspectionOption = {
  readonly id: OptionId;
  readonly code: string;
};

export type IdeInspectionState = {
  readonly language: Language;
  readonly finding: string;
  readonly code: readonly string[];
  readonly line: number;
  readonly target: string;
  readonly options: readonly InspectionOption[];
  readonly solved: boolean;
};

function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const shuffled = [...items];
  for (let index = shuffled.length - 1; index > 0; index--) {
    const swapIndex = Math.floor(random() * (index + 1));
    [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex]!, shuffled[index]!];
  }
  return shuffled;
}

export function pickTask(random: () => number, tasks: readonly InspectionTask[] = TASKS): InspectionTask {
  return tasks[Math.floor(random() * tasks.length)]!;
}

export function createPuzzle(task: InspectionTask, random: () => number): {
  readonly publicState: IdeInspectionState;
  readonly solution: OptionId;
} {
  const codes = shuffle([task.fix, ...task.distractors], random);
  const options = OPTION_IDS.map((id, index) => ({ id, code: codes[index]! }));
  const solution = options.find(({ code }) => code === task.fix)!.id;
  return {
    publicState: {
      language: task.language,
      finding: task.finding,
      code: [...task.code],
      line: task.line,
      target: task.target,
      options,
      solved: false,
    },
    solution,
  };
}

export function generatePuzzle(random: () => number) {
  return createPuzzle(pickTask(random), random);
}

export function isOptionId(value: unknown): value is OptionId {
  return typeof value === 'string' && (OPTION_IDS as readonly string[]).includes(value);
}

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isOption(value: unknown, index: number): value is InspectionOption {
  return isRecord(value) && value.id === OPTION_IDS[index] && typeof value.code === 'string';
}

export function readIdeInspectionState(value: unknown): IdeInspectionState | undefined {
  if (!isRecord(value)) return undefined;
  const { language, finding, code, line, target, options, solved } = value;
  const valid = (LANGUAGES as readonly unknown[]).includes(language)
    && typeof finding === 'string'
    && Array.isArray(code) && code.every((entry) => typeof entry === 'string')
    && typeof line === 'number' && Number.isInteger(line) && line >= 0 && line < code.length
    && typeof target === 'string'
    && Array.isArray(options) && options.length === OPTION_IDS.length && options.every(isOption)
    && typeof solved === 'boolean';
  return valid ? value as unknown as IdeInspectionState : undefined;
}
