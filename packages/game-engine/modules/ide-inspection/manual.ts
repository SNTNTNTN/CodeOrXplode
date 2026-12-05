import type { Difficulty, ManualEntry } from '../../src/index.js';
import { IDE_INSPECTION_ID } from './rules.js';

export function getIdeInspectionManual(difficulty: Difficulty): ManualEntry {
  return {
    moduleId: IDE_INSPECTION_ID,
    difficulty,
    title: 'IDE Inspection',
    rules: [
      'A JetBrains IDE inspection highlights code that works but is risky, slow or harder to read. Read the finding, then tap the Quick Fix that replaces the highlighted code.',
      'The right Quick Fix removes exactly the reported problem and keeps the behavior the same. A replacement that changes the result, flips a condition, changes a value or leaves the problem in place is wrong.',
      'A wrong replacement costs one strike. The right one solves the module.',
      'Size or length compared with zero: use the collection or string emptiness check with the same meaning. A not-equal comparison needs the negated check.',
      'Strings compared with == in Java: compare their content. Calling the method on the literal also stays safe when the variable is null.',
      'Type-coercing == in TypeScript: use the strict operator with the same operand and value.',
      'A let that is never reassigned: declare it as a constant and keep the value unchanged.',
      'A boolean compared with a literal: use the expression itself, negated only when it was compared with false.',
      'A temporary collection created only to read its size: count the elements with the same condition.',
      'A deprecated wrapper constructor: use the static factory method with the same value.',
      'Strings joined with +: use a string template that keeps every character of the original.',
      'An if-else null check: use a safe call with the same default value.',
      'A chain of && guarding nested properties: use optional chaining along the same path.',
    ],
    visibleInformation: [
      'The module shows the language, a short code sample with one highlighted line, the inspection finding and four replacements for the highlighted code.',
    ],
  };
}
