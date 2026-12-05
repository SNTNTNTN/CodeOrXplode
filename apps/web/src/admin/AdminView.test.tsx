import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AdminView } from './AdminView';
import { createMockBoothAdapter } from './mock-booth-adapter';

describe('AdminView', () => {
  it('renders the booth admin shell with dev mock banner when mocked', () => {
    const html = renderToStaticMarkup(<AdminView adapter={createMockBoothAdapter()} />);
    expect(html).toContain('Booth Admin');
    expect(html).toContain('DEV MOCK DATA');
    expect(html).toContain('Settings &amp; Rounds');
    expect(html).toContain('Rewards');
    expect(html).toContain('Offline Results');
    expect(html).toContain('Statistics');
  });

  it('hides the dev mock banner when given a non-mock adapter', () => {
    const nonMockAdapter = { ...createMockBoothAdapter(), isMock: false };
    const html = renderToStaticMarkup(<AdminView adapter={nonMockAdapter} />);
    expect(html).toContain('Booth Admin');
    expect(html).not.toContain('DEV MOCK DATA');
  });
});
