import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createMockBoothAdapter } from '../admin';
import { LeaderboardView } from './LeaderboardView';

describe('LeaderboardView', () => {
  it('renders Solo leaderboard skeleton with easy, normal, and hard filters', () => {
    const html = renderToStaticMarkup(<LeaderboardView adapter={createMockBoothAdapter()} />);
    expect(html).toContain('Solo Leaderboard');
    expect(html).toContain('DEV MOCK DATA');
    expect(html).toContain('easy');
    expect(html).toContain('normal');
    expect(html).toContain('hard');
  });
});
