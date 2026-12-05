import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AdminView } from './AdminView';
import { createMockBoothAdapter } from './mock-booth-adapter';
import { RewardsOverview } from './rewards';

describe('AdminView', () => {
  it('renders the admin login gate when locked', () => {
    const html = renderToStaticMarkup(<AdminView adapter={createMockBoothAdapter()} />);
    expect(html).toContain('Booth Admin Sign In');
    expect(html).toContain('Booth Operator Console');
    expect(html).toContain('alt="JetBrains"');
    expect(html).toContain('DEV MOCK DATA');
    expect(html).toContain('Admin Password');
  });

  it('renders the unlocked booth admin workspace with dev mock banner', () => {
    const html = renderToStaticMarkup(
      <AdminView adapter={createMockBoothAdapter()} initialAuthenticated />,
    );
    expect(html).toContain('Booth Admin');
    expect(html).toContain('alt="JetBrains"');
    expect(html).toContain('DEV MOCK DATA');
    expect(html).toContain('Sign Out');
    expect(html).toContain('Settings &amp; Rounds');
    expect(html).toContain('Rewards');
    expect(html).toContain('Offline Results');
    expect(html).toContain('Statistics');
  });

  it('hides the dev mock banner when given a non-mock adapter', () => {
    const nonMockAdapter = { ...createMockBoothAdapter(), isMock: false };
    const html = renderToStaticMarkup(
      <AdminView adapter={nonMockAdapter} initialAuthenticated />,
    );
    expect(html).toContain('Booth Admin');
    expect(html).not.toContain('DEV MOCK DATA');
  });

  it('renders unavailable reward state clearly in RewardsOverview', () => {
    const html = renderToStaticMarkup(
      <RewardsOverview
        inventory={{
          eventId: 'evt-1',
          windows: {
            eventStartAtMs: 0,
            eventDurationMs: 24 * 60 * 60 * 1000,
            windowDurationMs: 4 * 60 * 60 * 1000,
            currentWindowIndex: 0,
            totalWindows: 6,
          },
          items: [
            {
              rewardId: 'rew-kodee',
              name: 'Kodee Plush',
              tier: 'gold',
              initialStock: 6,
              remainingStock: 5,
              currentWindowQuota: 1,
              carryoverFromPrevious: 0,
              currentWindowRemaining: 0,
              availability: 'unavailable',
              thresholdDescription: 'Top score in window',
              enabled: true,
            },
          ],
        }}
        claims={[
          {
            claimId: 'claim-1',
            claimCode: 'KODE-1234',
            eventId: 'evt-1',
            participantId: 'p-1',
            playerName: 'Ada',
            sessionId: 'sess-1',
            rewardId: 'rew-kodee',
            rewardName: 'Kodee Plush',
            tier: 'gold',
            status: 'unavailable',
            createdAtMs: 0,
          },
        ]}
        busyClaimId={null}
        onUpdatePolicy={async () => undefined}
        onConfirmClaim={() => undefined}
      />,
    );
    expect(html).toContain('Kodee Plush');
    expect(html).toContain('Unavailable');
    expect(html).toContain('Quota &amp; Policy Configuration');
  });
});
