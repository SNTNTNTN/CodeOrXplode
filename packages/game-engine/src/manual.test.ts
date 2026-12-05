import { describe, expect, it } from 'vitest';
import { getManual } from './index.js';

describe('getManual', () => {
  it.each(['easy', 'medium', 'hard'] as const)('returns only public English rules for %s', (difficulty) => {
    const manual = getManual(difficulty, ['test-module']);

    expect(JSON.parse(JSON.stringify(manual))).toStrictEqual([{
      moduleId: 'test-module',
      difficulty,
      title: 'Test Module',
      rules: [
        'Submit one digit from 0 to 9. A correct guess solves the module.',
        'An incorrect guess counts as a strike during a round.',
      ],
      visibleInformation: [
        'The module shows the available digits and whether it has been solved.',
      ],
    }]);
  });

  it('returns entries only for requested module types and reports missing entries', () => {
    expect(getManual('easy', [])).toEqual([]);
    expect(getManual('easy', ['test-module', 'test-module'])).toHaveLength(1);
    expect(() => getManual('easy', ['unregistered'])).toThrow('No manual entry for module: unregistered');
  });
});
