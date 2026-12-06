export const WIRES_ID = 'wires';
export const WIRE_COLORS = ['blue', 'red', 'white', 'black'] as const;

export type WireColor = (typeof WIRE_COLORS)[number];
export type WireOrder = readonly WireColor[];
export type WiresState = {
  readonly wires: WireOrder;
  readonly cut: readonly WireColor[];
  readonly solved: boolean;
};
export type WireRule = {
  readonly text: string;
  readonly applies: (wires: WireOrder) => boolean;
  readonly cut: (wires: WireOrder) => WireColor;
};

function isDirectlyAbove(wires: WireOrder, upper: WireColor, lower: WireColor): boolean {
  return wires.indexOf(upper) + 1 === wires.indexOf(lower);
}

function areTouching(wires: WireOrder, first: WireColor, second: WireColor): boolean {
  return Math.abs(wires.indexOf(first) - wires.indexOf(second)) === 1;
}

function color(wire: WireColor) {
  return () => wire;
}

function position(index: number) {
  return (wires: WireOrder) => wires[index]!;
}

export const WIRE_RULES: readonly WireRule[] = [
  { text: 'If the black wire is directly above the blue wire, cut the red wire.', applies: (w) => isDirectlyAbove(w, 'black', 'blue'), cut: color('red') },
  { text: 'If the red wire is directly above the black wire, cut the black wire.', applies: (w) => isDirectlyAbove(w, 'red', 'black'), cut: color('black') },
  { text: 'If the top wire is blue, cut the white wire.', applies: (w) => w[0] === 'blue', cut: color('white') },
  { text: 'If the blue wire is directly above the white wire, cut the bottom wire.', applies: (w) => isDirectlyAbove(w, 'blue', 'white'), cut: position(3) },
  { text: 'If the red wire is directly above the white wire, cut the third wire.', applies: (w) => isDirectlyAbove(w, 'red', 'white'), cut: position(2) },
  { text: 'If the blue and red wires are not next to each other, cut the bottom wire.', applies: (w) => !areTouching(w, 'blue', 'red'), cut: position(3) },
  { text: 'If the bottom wire is red, cut the top wire.', applies: (w) => w[3] === 'red', cut: position(0) },
  { text: 'If the top wire is black, cut the second wire.', applies: (w) => w[0] === 'black', cut: position(1) },
  { text: 'If the red and white wires are not next to each other, cut the blue wire.', applies: (w) => !areTouching(w, 'red', 'white'), cut: color('blue') },
  { text: 'Otherwise, cut the red wire.', applies: () => true, cut: color('red') },
];

function permutations(items: readonly WireColor[]): WireOrder[] {
  if (items.length <= 1) return [items];
  return items.flatMap((item, index) =>
    permutations([...items.slice(0, index), ...items.slice(index + 1)]).map((rest) => [item, ...rest]));
}

export const WIRE_ORDERS: readonly WireOrder[] = permutations(WIRE_COLORS);

export function findRuleIndex(wires: WireOrder): number {
  return WIRE_RULES.findIndex((rule) => rule.applies(wires));
}

export function getWireToCut(wires: WireOrder): WireColor {
  return WIRE_RULES[findRuleIndex(wires)]!.cut(wires);
}

const ORDERS_BY_RULE: readonly (readonly WireOrder[])[] = WIRE_RULES.map((_, ruleIndex) =>
  WIRE_ORDERS.filter((wires) => findRuleIndex(wires) === ruleIndex));

export function generateWires(random: () => number): { readonly publicState: WiresState; readonly solution: WireColor } {
  const candidates = ORDERS_BY_RULE[Math.floor(random() * ORDERS_BY_RULE.length)]!;
  const wires = candidates[Math.floor(random() * candidates.length)]!;
  return { publicState: { wires, cut: [], solved: false }, solution: getWireToCut(wires) };
}

export function isWireColor(value: unknown): value is WireColor {
  return typeof value === 'string' && (WIRE_COLORS as readonly string[]).includes(value);
}

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isColorList(value: unknown): value is readonly WireColor[] {
  return Array.isArray(value) && value.every(isWireColor) && new Set(value).size === value.length;
}

export function readWiresState(value: unknown): WiresState | undefined {
  if (!isRecord(value)) return undefined;
  const { wires, cut, solved } = value;
  const valid = isColorList(wires) && wires.length === WIRE_COLORS.length && isColorList(cut) && typeof solved === 'boolean';
  return valid ? { wires, cut, solved } : undefined;
}
