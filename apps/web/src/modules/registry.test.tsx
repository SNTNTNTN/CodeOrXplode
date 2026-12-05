import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { moduleRegistry } from './registry.js';

describe('web module registry', () => {
  it('renders the existing test module from its public state', () => {
    const TestModule = moduleRegistry['test-module']!;
    const onAction = () => undefined;
    const playing = renderToStaticMarkup(<TestModule publicState={{ solved: false }} onAction={onAction} />);
    const solved = renderToStaticMarkup(<TestModule publicState={{ solved: true }} onAction={onAction} />);

    expect(playing.match(/<button/g)).toHaveLength(10);
    expect(playing).not.toContain('disabled');
    expect(solved.match(/disabled/g)).toHaveLength(10);
    expect(solved).toContain('Module solved');
  });
});
