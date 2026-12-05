const PIO2_HI = 1.57079632673412561417e+00;
const PIO2_LO = 6.07710050650619224932e-11;
const TWO_OVER_PI = 6.36619772367581382433e-01;
const PI = 3.14159265358979311600e+00;
const HALF_PI = 1.57079632679489655800e+00;

const S1 = -1.66666666666666324348e-01;
const S2 = 8.33333333332248946124e-03;
const S3 = -1.98412698298579493134e-04;
const S4 = 2.75573137070700676789e-06;
const S5 = -2.50507602534068634195e-08;
const S6 = 1.58969099521155010221e-10;

const C1 = 4.16666666666666019037e-02;
const C2 = -1.38888888888741095749e-03;
const C3 = 2.48015872894767294178e-05;
const C4 = -2.75573143513906633035e-07;
const C5 = 2.08757232129817482790e-09;
const C6 = -1.13596475577881948265e-11;

const ATAN_HI = [4.63647609000806093515e-01, 7.85398163397448278999e-01, 9.82793723247329054082e-01, 1.57079632679489655800e+00];
const ATAN_LO = [2.26987774529616870924e-17, 3.06161699786838301793e-17, 1.39033110312309984516e-17, 6.12323399573676603587e-17];
const AT = [
  3.33333333333329318027e-01, -1.99999999998764832476e-01, 1.42857142725034663711e-01, -1.11111104054623557880e-01,
  9.09088713343650656196e-02, -7.69187620504482999495e-02, 6.66107313738753120669e-02, -5.83357013379057348645e-02,
  4.97687799461593236017e-02, -3.65315727442169155270e-02, 1.62858201153657823623e-02,
];

export const MAX_TRIG_ARGUMENT = 1e5;

function kernelSin(x: number): number {
  const z = x * x;
  return x + z * x * (S1 + z * (S2 + z * (S3 + z * (S4 + z * (S5 + z * S6)))));
}

function kernelCos(x: number): number {
  const z = x * x;
  return 1 - 0.5 * z + z * z * (C1 + z * (C2 + z * (C3 + z * (C4 + z * (C5 + z * C6)))));
}

function reduce(x: number): { readonly quadrant: number; readonly remainder: number } {
  if (!Number.isFinite(x) || Math.abs(x) > MAX_TRIG_ARGUMENT) {
    throw new RangeError(`Trigonometric argument out of range: ${x}`);
  }
  const k = Math.round(x * TWO_OVER_PI);
  return { quadrant: ((k % 4) + 4) % 4, remainder: (x - k * PIO2_HI) - k * PIO2_LO };
}

export function sin(x: number): number {
  const { quadrant, remainder } = reduce(x);
  switch (quadrant) {
    case 0: return kernelSin(remainder);
    case 1: return kernelCos(remainder);
    case 2: return -kernelSin(remainder);
    default: return -kernelCos(remainder);
  }
}

export function cos(x: number): number {
  const { quadrant, remainder } = reduce(x);
  switch (quadrant) {
    case 0: return kernelCos(remainder);
    case 1: return -kernelSin(remainder);
    case 2: return -kernelCos(remainder);
    default: return kernelSin(remainder);
  }
}

function atanOfNonNegative(value: number): number {
  let x = value;
  let index: number;
  if (x < 0.4375) {
    index = -1;
  } else if (x < 0.6875) {
    index = 0;
    x = (2 * x - 1) / (2 + x);
  } else if (x < 1.1875) {
    index = 1;
    x = (x - 1) / (x + 1);
  } else if (x < 2.4375) {
    index = 2;
    x = (x - 1.5) / (1 + 1.5 * x);
  } else {
    index = 3;
    x = -1 / x;
  }
  const z = x * x;
  const w = z * z;
  const odd = z * (AT[0]! + w * (AT[2]! + w * (AT[4]! + w * (AT[6]! + w * (AT[8]! + w * AT[10]!)))));
  const even = w * (AT[1]! + w * (AT[3]! + w * (AT[5]! + w * (AT[7]! + w * AT[9]!))));
  if (index < 0) return x - x * (odd + even);
  return ATAN_HI[index]! - ((x * (odd + even) - ATAN_LO[index]!) - x);
}

export function atan(x: number): number {
  if (Number.isNaN(x)) return NaN;
  if (x === Infinity) return HALF_PI;
  if (x === -Infinity) return -HALF_PI;
  return x < 0 ? -atanOfNonNegative(-x) : atanOfNonNegative(x);
}

export function atan2(y: number, x: number): number {
  if (Number.isNaN(x) || Number.isNaN(y)) return NaN;
  if (x === 0) return y > 0 ? HALF_PI : y < 0 ? -HALF_PI : 0;
  const angle = atan(y / x);
  if (x > 0) return angle;
  return y >= 0 ? angle + PI : angle - PI;
}

export function hypot(x: number, y: number): number {
  return Math.sqrt(x * x + y * y);
}
