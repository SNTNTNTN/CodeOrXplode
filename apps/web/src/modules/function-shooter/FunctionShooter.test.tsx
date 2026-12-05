import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { FunctionShooter } from './index.js';

const STATE = { type: 'linear', targetX: 6, targetY: 4, solved: false } as const;
const IGNORE_ACTION = () => undefined;

describe('FunctionShooter', () => {
  it('starts with an accessible target, a dashed preview and touch-sized controls', () => {
    const html = renderToStaticMarkup(<FunctionShooter publicState={STATE} onAction={IGNORE_ACTION} />);

    expect(html).toContain('f(x) = kx + n');
    expect(html).toContain('Target at x 6, y 4.00. Aiming preview.');
    expect(html).toMatch(/<polyline points="[^"]+ 80,[^" ]+"[^>]+stroke-dasharray="5 4"/);
    expect(html).toContain('fill="#39a8ff"');
    expect(html).toContain('min-height: 44px');
    expect(html).toContain('min-height:44px');
  });

  it('shows a confirmed hit and locks all controls once the engine reports solved', () => {
    const html = renderToStaticMarkup(<FunctionShooter publicState={{ ...STATE, solved: true }} onAction={IGNORE_ACTION} />);

    expect(html).toContain('Target hit');
    expect(html.match(/disabled=""/g)).toHaveLength(3);
  });
});
