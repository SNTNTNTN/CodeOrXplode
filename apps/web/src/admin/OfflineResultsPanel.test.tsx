import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { OfflineResultsPanel } from './OfflineResultsPanel';

describe('OfflineResultsPanel', () => {
  it('renders manual JSON payload import form and pending review queue', () => {
    const html = renderToStaticMarkup(
      <OfflineResultsPanel
        entries={[
          {
            importId: 'imp-1',
            sessionId: 'sess-offline-901',
            eventId: 'evt-1',
            playerName: 'Alan',
            mode: 'solo',
            difficulty: 'normal',
            claimedElapsedMs: 105_000,
            claimedStrikes: 1,
            claimedScoreMs: 120_000,
            replayedValid: true,
            validationErrors: [],
            status: 'pending',
            submittedAtMs: 1_000,
          },
          {
            importId: 'imp-2',
            sessionId: 'sess-offline-invalid',
            eventId: 'evt-1',
            playerName: 'Bad',
            mode: 'solo',
            difficulty: 'normal',
            claimedElapsedMs: 0,
            claimedStrikes: 0,
            claimedScoreMs: 0,
            replayedValid: false,
            validationErrors: ['Invalid elapsedMs'],
            status: 'rejected',
            reason: 'Invalid elapsedMs',
            submittedAtMs: 2_000,
          },
        ]}
        onImportPayload={async () => {
          throw new Error('unused');
        }}
        onApprove={async () => undefined}
        onReject={async () => undefined}
      />,
    );

    expect(html).toContain('Manual Offline Result Import');
    expect(html).toContain('Import Payload');
    expect(html).toContain('1 pending review');
    expect(html).toContain('sess-offline-901');
    expect(html).toContain('Valid');
    expect(html).toContain('Approve');
    expect(html).toContain('Reject');
    expect(html).toContain('Invalid elapsedMs');
  });
});
