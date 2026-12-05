import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createMockBoothAdapter } from '../admin';
import { SpectatorView } from './SpectatorView';

describe('SpectatorView', () => {
  it('renders Spectator display skeleton with dev mock banner', () => {
    const html = renderToStaticMarkup(<SpectatorView adapter={createMockBoothAdapter()} />);
    expect(html).toContain('Code or Explode');
    expect(html).toContain('DEV MOCK DATA');
    expect(html).toContain('Connecting to booth display...');
  });
});
