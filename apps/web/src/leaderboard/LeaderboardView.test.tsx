import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createMockBoothAdapter } from '../admin';
import { LeaderboardView } from './LeaderboardView';

describe('LeaderboardView', () => {
  it('renders Solo leaderboard with JetBrains branding and difficulty filters', () => {
    const html = renderToStaticMarkup(<LeaderboardView adapter={createMockBoothAdapter()} />);
    expect(html).toContain('Solo Leaderboard');
    expect(html).toContain('alt="JetBrains"');
    expect(html).toContain('DEV MOCK DATA');
    expect(html).toContain('easy');
    expect(html).toContain('normal');
    expect(html).toContain('hard');
  });

  it('renders top-3 podium, shared tie ranks, seconds formatting, and defused/exploded badges', async () => {
    const adapter = createMockBoothAdapter();
    const entries = await adapter.getLeaderboard({ difficulty: 'normal' });
    const html = renderToStaticMarkup(
      <LeaderboardView adapter={adapter} initialEntries={entries} />,
    );

    expect(html).toContain('Linus');
    expect(html).toContain('Grace');
    expect(html).toContain('Margaret');
    expect(html).toContain('#1');
    expect(html).toContain('#3');
    expect(html).toContain('#4');
    expect(html).toContain('92.400 s');
    expect(html).toContain('114.200 s');
    expect(html).toContain('DEFUSED');
    expect(html).toContain('EXPLODED');
    expect(html).toContain('4/4');
    expect(html).toContain('2/4');
  });
});
