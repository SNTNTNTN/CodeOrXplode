import type { Difficulty, ManualEntry } from '../../src/index.js';
import { FUNCTION_SHOOTER_ID } from './rules.js';

export function getFunctionShooterManual(difficulty: Difficulty): ManualEntry {
  return {
    moduleId: FUNCTION_SHOOTER_ID,
    difficulty,
    title: 'Function Shooter',
    rules: [
      'Adjust the sliders so the curve passes through the target. FIRE reveals the full curve.',
      'A shot hits when the curve is within 0.5 vertical units of the target at the target’s x-coordinate.',
      'Linear: k sets the slope and n moves the line up or down.',
      'Quadratic: a controls width and opening direction. p moves the vertex horizontally and q sets its height.',
      'Sine and cosine: a sets amplitude and flips the wave when negative. b controls frequency and c sets the midline. The angle is in radians.',
      'Absolute value: a controls steepness and opening direction. p moves the tip horizontally and q sets its height.',
    ],
    visibleInformation: ['The player sees the formula, sliders, and target. The aiming preview shows only the curve from x = 0 to x = 2.5.'],
  };
}
