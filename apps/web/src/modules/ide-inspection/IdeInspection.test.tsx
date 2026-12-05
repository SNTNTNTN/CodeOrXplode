import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { IdeInspectionState } from '../../../../../packages/game-engine/modules/ide-inspection/rules.js';
import { IdeInspection } from './index.js';
import { moduleRegistry } from '../registry.js';

const STATE: IdeInspectionState = {
  language: 'Kotlin',
  finding: 'The size of a collection is compared with zero.',
  code: ['fun describe(items: List<String>): String {', '    if (items.size == 0) return "No items"', '}'],
  line: 1,
  target: 'items.size == 0',
  options: [
    { id: 'a', code: 'items.isNotEmpty()' },
    { id: 'b', code: 'items.isEmpty()' },
    { id: 'c', code: 'items.size < 0' },
    { id: 'd', code: 'items.first().isEmpty()' },
  ],
  solved: false,
};
const IGNORE_ACTION = () => undefined;

describe('IdeInspection', () => {
  it('shows the code, the highlighted line, the finding and four touch-sized options', () => {
    const html = renderToStaticMarkup(<IdeInspection publicState={STATE} onAction={IGNORE_ACTION} />);

    expect(html).toContain('Inspection · Kotlin');
    expect(html).toContain('cox-module-stage');
    expect(html).toMatch(/<code aria-current="true"[^>]*>    if \(items.size == 0\) return &quot;No items&quot;<\/code>/);
    expect(html.match(/aria-current/g)).toHaveLength(1);
    expect(html).toContain(STATE.finding);
    expect(html).toContain('Replace <code');
    expect(html.match(/<button/g)).toHaveLength(4);
    expect(html).toContain('min-height: 44px');
    expect(html).not.toContain('disabled');
    expect(html).toContain('Pick the Quick Fix');
  });

  it('locks every option once the engine reports the module solved', () => {
    const html = renderToStaticMarkup(<IdeInspection publicState={{ ...STATE, solved: true }} onAction={IGNORE_ACTION} />);

    expect(html).toContain('Quick Fix applied');
    expect(html.match(/disabled=""/g)).toHaveLength(4);
  });

  it('locks the options while a choice is being checked', () => {
    const html = renderToStaticMarkup(<IdeInspection publicState={STATE} onAction={IGNORE_ACTION} pending />);

    expect(html).toContain('Checking fix…');
    expect(html.match(/disabled=""/g)).toHaveLength(4);
  });

  it('stays out of the playable registry until the team adds it to the demo', () => {
    expect(moduleRegistry['ide-inspection']).toBeUndefined();
  });
});
