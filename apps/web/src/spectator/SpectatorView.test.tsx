import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createMockBoothAdapter } from '../admin';
import { SpectatorView } from './SpectatorView';

describe('SpectatorView', () => {
  it('renders the 3D bomb showcase, QR join code, and compact live leaderboard together', async () => {
    const adapter = createMockBoothAdapter({ nowMs: () => 1_800_000_000_000 });
    const snapshot = await adapter.getSpectatorSnapshot();
    const entries = await adapter.getLeaderboard({ difficulty: 'normal' });

    const html = renderToStaticMarkup(
      <SpectatorView adapter={adapter} initialSnapshot={snapshot} initialEntries={entries} />,
    );

    expect(html).toContain('alt="JetBrains"');
    expect(html).toContain('Defuse the code in 3 minutes.');
    expect(html).toContain('jb-cube');
    expect(html).toContain('Scan to play');
    expect(html).toContain('/play');
    expect(html).toContain('Leaderboard');
    expect(html).toContain('Time to beat');
    expect(html).toContain('Linus');
    expect(html).toContain('Grace');
    expect(html).toContain('Margaret');
    expect(html).toContain('92.400 s');
    expect(html).toContain('Defused');
    expect(html).toContain('Exploded');
    expect(html).toContain('1 playing now');
    expect(html).not.toContain('Display is STALE');
    expect(html).not.toContain('ACTIVE SOLO ROUND');
  });

  it('shows difficulty filters and empty-state prompt when no rounds exist for a tier', async () => {
    const adapter = createMockBoothAdapter({ nowMs: () => 1_800_000_000_000 });
    const snapshot = await adapter.getSpectatorSnapshot();

    const html = renderToStaticMarkup(
      <SpectatorView
        adapter={adapter}
        initialSnapshot={snapshot}
        initialEntries={[]}
        initialDifficulty="hard"
      />,
    );

    expect(html).toContain('easy');
    expect(html).toContain('normal');
    expect(html).toContain('hard');
    expect(html).toContain('No completed hard rounds yet');
  });

  it('shows offline banner accurately when disconnected', async () => {
    const adapter = createMockBoothAdapter({
      nowMs: () => 1_800_000_000_000,
      connectionState: 'offline',
    });
    const snapshot = await adapter.getSpectatorSnapshot();
    const entries = await adapter.getLeaderboard({ difficulty: 'normal' });

    const html = renderToStaticMarkup(
      <SpectatorView adapter={adapter} initialSnapshot={snapshot} initialEntries={entries} />,
    );

    expect(html).toContain('Display is OFFLINE — showing last known standings');
    expect(html).toContain('Scan to play');
  });
});
