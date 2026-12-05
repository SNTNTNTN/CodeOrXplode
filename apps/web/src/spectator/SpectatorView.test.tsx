import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { createMockBoothAdapter, type SpectatorSnapshot } from '../admin';
import { SpectatorView } from './SpectatorView';

describe('SpectatorView', () => {
  it('renders connecting state with JetBrains branding and dev mock badge', () => {
    const html = renderToStaticMarkup(<SpectatorView adapter={createMockBoothAdapter()} />);
    expect(html).toContain('Code or Explode');
    expect(html).toContain('alt="JetBrains"');
    expect(html).toContain('DEV MOCK DATA');
    expect(html).toContain('Connecting to booth display...');
  });

  it('renders idle attract screen with QR code CTA, booth record, and top-3 preview', async () => {
    const adapter = createMockBoothAdapter({ nowMs: () => 1_800_000_000_000 });
    await adapter.resetSpectator();
    const snapshot = await adapter.getSpectatorSnapshot();
    const topThree = await adapter.getLeaderboard({ difficulty: 'normal', limit: 3 });

    const html = renderToStaticMarkup(
      <SpectatorView adapter={adapter} initialSnapshot={snapshot} initialTopThree={topThree} />,
    );

    expect(html).toContain('DEFUSE THE CODE IN 3 MINUTES');
    expect(html).toContain('SCAN TO PLAY');
    expect(html).toContain('/play');
    expect(html).toContain('BOOTH RECORD');
    expect(html).toContain('92.400 s');
    expect(html).toContain('TOP 3 STANDINGS');
    expect(html).toContain('Grace');
  });

  it('renders active Solo HUD, critical timer under 30s, Function Shooter SVG plot, and zero manual leakage', async () => {
    const now = 1_800_000_000_000;
    const adapter = createMockBoothAdapter({ nowMs: () => now });
    const snapshot = await adapter.getSpectatorSnapshot();

    const criticalSnapshot: SpectatorSnapshot = {
      ...snapshot,
      serverTimeMs: now,
      featuredSession: snapshot.featuredSession
        ? {
            ...snapshot.featuredSession,
            deadlineAtMs: now + 24_500,
          }
        : null,
    };

    const html = renderToStaticMarkup(
      <SpectatorView adapter={adapter} initialSnapshot={criticalSnapshot} />,
    );

    expect(html).toContain('Ada');
    expect(html).toContain('00:25');
    expect(html).toContain('spectator-timer-critical');
    expect(html).toContain('2 / 4');
    expect(html).toContain('1 / 3');
    expect(html).toContain('Validated Module Telemetry');
    expect(html).toContain('Function Shooter');
    expect(html).toContain('HIT · SOLVED');
    expect(html).toContain('Public Function Shooter shot plot');
    expect(html).not.toContain('Manual');
  });

  it('renders stale/offline banner and multi-session selector when multiple rounds run', async () => {
    const adapter = createMockBoothAdapter({
      nowMs: () => 1_800_000_000_000,
      connectionState: 'offline',
    });
    await adapter.startRound('Katherine');
    const snapshot = await adapter.getSpectatorSnapshot();

    const html = renderToStaticMarkup(
      <SpectatorView adapter={adapter} initialSnapshot={snapshot} />,
    );

    expect(html).toContain('Display is OFFLINE — showing last known state');
    expect(html).toContain('Featured session:');
    expect(html).toContain('Katherine (normal)');
    expect(html).toContain('Ada (normal)');
  });
});
