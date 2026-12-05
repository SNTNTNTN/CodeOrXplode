import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { ManualBook } from './manual-book.js';
import { ManualView } from './ManualView.js';

const ALPHA = { moduleId: 'alpha', title: 'Alpha', rules: ['Press the red key.'], visibleInformation: ['Three keys are shown.'] };
const BETA = { moduleId: 'beta', title: 'Beta', rules: ['Cut the second wire.'], visibleInformation: [] };

function render(book: ManualBook) {
  return renderToStaticMarkup(<ManualView book={book} />);
}

describe('ManualView', () => {
  it('renders each page with its rules and visible information', () => {
    const markup = render({ difficulty: 'medium', entries: [ALPHA], missingModuleIds: [] });

    expect(markup).toContain('Defusal manual');
    expect(markup).toContain('Medium');
    expect(markup).toContain('id="manual-alpha"');
    expect(markup).toContain('Press the red key.');
    expect(markup).toContain('Three keys are shown.');
    expect(markup).not.toContain('Manual contents');
  });

  it('adds a contents list when there are several pages', () => {
    const markup = render({ difficulty: 'easy', entries: [ALPHA, BETA], missingModuleIds: [] });

    expect(markup).toContain('aria-label="Manual contents"');
    expect(markup).toContain('href="#manual-alpha"');
    expect(markup).toContain('href="#manual-beta"');
    expect(markup.match(/What the module shows/g)).toHaveLength(1);
  });

  it('lists modules that have no page yet', () => {
    const markup = render({ difficulty: 'easy', entries: [], missingModuleIds: ['product-pool'] });

    expect(markup).toContain('No manual pages are available');
    expect(markup).toContain('No manual page yet for: Product Pool.');
  });
});
