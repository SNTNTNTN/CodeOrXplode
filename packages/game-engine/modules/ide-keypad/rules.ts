export const IDE_KEYPAD_ID = 'ide-keypad';
export const SERIAL_LENGTH = 7;
export const IDE_BUTTONS = ['intellij', 'datagrip', 'pycharm', 'webstorm'] as const;
const SERIAL_CHARACTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ0123456789';
const DIGITS = '0123456789';
const SERIAL_PATTERN = new RegExp(`^[A-Z0-9]{${SERIAL_LENGTH - 1}}[0-9]$`);

export type IdeButton = (typeof IDE_BUTTONS)[number];
export type IdeKeypadState = {
  readonly serial: string;
  readonly buttons: readonly IdeButton[];
  readonly pressed: readonly IdeButton[];
  readonly solved: boolean;
};

export const IDE_NAMES: Readonly<Record<IdeButton, string>> = {
  intellij: 'IntelliJ IDEA',
  datagrip: 'DataGrip',
  pycharm: 'PyCharm',
  webstorm: 'WebStorm',
};

function pick(characters: string, random: () => number): string {
  return characters[Math.floor(random() * characters.length)]!;
}

function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const shuffled = [...items];
  for (let index = shuffled.length - 1; index > 0; index--) {
    const swapIndex = Math.floor(random() * (index + 1));
    [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex]!, shuffled[index]!];
  }
  return shuffled;
}

export function isSerial(value: unknown): value is string {
  return typeof value === 'string' && SERIAL_PATTERN.test(value);
}

export function getPressOrder(serial: string): readonly IdeButton[] {
  return Number(serial[serial.length - 1]) % 2 === 0 ? IDE_BUTTONS : [...IDE_BUTTONS].reverse();
}

export function generateKeypad(random: () => number): {
  readonly publicState: IdeKeypadState;
  readonly solution: readonly IdeButton[];
} {
  const prefix = Array.from({ length: SERIAL_LENGTH - 1 }, () => pick(SERIAL_CHARACTERS, random)).join('');
  const serial = prefix + pick(DIGITS, random);
  return {
    publicState: { serial, buttons: shuffle(IDE_BUTTONS, random), pressed: [], solved: false },
    solution: getPressOrder(serial),
  };
}

export function isIdeButton(value: unknown): value is IdeButton {
  return typeof value === 'string' && (IDE_BUTTONS as readonly string[]).includes(value);
}

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isButtonList(value: unknown): value is readonly IdeButton[] {
  return Array.isArray(value) && value.length <= IDE_BUTTONS.length && value.every(isIdeButton)
    && new Set(value).size === value.length;
}

export function readIdeKeypadState(value: unknown): IdeKeypadState | undefined {
  if (!isRecord(value)) return undefined;
  const { serial, buttons, pressed, solved } = value;
  const valid = isSerial(serial) && typeof solved === 'boolean'
    && isButtonList(buttons) && buttons.length === IDE_BUTTONS.length && isButtonList(pressed);
  return valid ? { serial, buttons, pressed, solved } : undefined;
}

export function readSerial(value: unknown): string | undefined {
  return readIdeKeypadState(value)?.serial;
}
