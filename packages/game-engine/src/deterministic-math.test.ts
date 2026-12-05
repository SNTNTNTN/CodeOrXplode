import { describe, expect, it } from 'vitest';
import { atan, atan2, cos, hypot, MAX_TRIG_ARGUMENT, sin } from './deterministic-math.js';

const SAMPLES = Array.from({ length: 4001 }, (_, index) => -20 + index * 0.01);

describe('deterministic math', () => {
  it('matches Math.sin and Math.cos within a few ulps over the module argument range', () => {
    for (const x of [...SAMPLES, Math.PI, -Math.PI, Math.PI / 2, 2 * Math.PI, 1e-9, -1e-300]) {
      expect(Math.abs(sin(x) - Math.sin(x))).toBeLessThan(4e-16);
      expect(Math.abs(cos(x) - Math.cos(x))).toBeLessThan(4e-16);
    }
  });

  it('returns exact values at zero', () => {
    expect(sin(0)).toBe(0);
    expect(cos(0)).toBe(1);
    expect(atan(0)).toBe(0);
    expect(atan2(0, 0)).toBe(0);
  });

  it('rejects arguments that would lose precision in range reduction', () => {
    for (const x of [NaN, Infinity, -Infinity, MAX_TRIG_ARGUMENT * 2]) {
      expect(() => sin(x)).toThrow(RangeError);
      expect(() => cos(x)).toThrow(RangeError);
    }
  });

  it('matches Math.atan2 in every quadrant and on the axes', () => {
    for (const y of [-7, -1, -0.3, 0, 0.3, 1, 7]) {
      for (const x of [-7, -1, -0.3, 0, 0.3, 1, 7]) {
        expect(Math.abs(atan2(y, x) - Math.atan2(y, x)), `${y},${x}`).toBeLessThan(1e-15);
      }
    }
    for (const t of SAMPLES) expect(Math.abs(atan(t) - Math.atan(t))).toBeLessThan(3e-16);
    expect(atan(Infinity)).toBe(Math.PI / 2);
    expect(Number.isNaN(atan2(NaN, 1))).toBe(true);
  });

  it('computes hypot from correctly rounded arithmetic', () => {
    expect(hypot(3, 4)).toBe(5);
    expect(hypot(-5, 12)).toBe(13);
    expect(Math.abs(hypot(1.1, 2.2) - Math.hypot(1.1, 2.2))).toBeLessThan(1e-15);
  });
});
