import type { RewardClaim, RewardInventorySummary } from '../booth-contract';

export interface RewardsOverviewProps {
  readonly inventory: RewardInventorySummary | null;
  readonly claims: readonly RewardClaim[];
  readonly onConfirmClaim: (claimId: string) => void;
  readonly busyClaimId: string | null;
}

export function RewardsOverview({
  inventory,
  claims,
  onConfirmClaim,
  busyClaimId,
}: RewardsOverviewProps) {
  if (!inventory) {
    return <p className="booth-muted">Loading reward inventory...</p>;
  }

  const windowHours = Math.round(inventory.windows.windowDurationMs / (60 * 60 * 1000));

  return (
    <section className="booth-section">
      <div className="booth-section-header">
        <h2>Rewards &amp; Inventory</h2>
        <span className="booth-pill">
          Window {inventory.windows.currentWindowIndex + 1} / {inventory.windows.totalWindows} ({windowHours}h)
        </span>
      </div>

      <div className="booth-card-grid">
        {inventory.items.map((item) => {
          const isWindowDepleted = item.currentWindowRemaining <= 0 || item.remainingStock <= 0;
          return (
            <article key={item.rewardId} className="booth-card">
              <div className="booth-card-top">
                <strong>{item.name}</strong>
                <span className={`booth-badge booth-badge-${item.tier}`}>{item.tier}</span>
              </div>
              <p className="booth-muted">{item.thresholdDescription}</p>
              <dl className="booth-kv">
                <div>
                  <dt>Total Remaining</dt>
                  <dd>
                    {item.remainingStock} / {item.initialStock}
                  </dd>
                </div>
                <div>
                  <dt>Window Available</dt>
                  <dd>
                    {isWindowDepleted ? 'Unavailable' : `${item.currentWindowRemaining} / ${item.currentWindowQuota}`}
                  </dd>
                </div>
              </dl>
            </article>
          );
        })}
      </div>

      <h3>Reward Claims</h3>
      {claims.length === 0 ? (
        <p className="booth-muted">No claims recorded for this event.</p>
      ) : (
        <table className="booth-table">
          <thead>
            <tr>
              <th>Code</th>
              <th>Player</th>
              <th>Reward</th>
              <th>Status</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {claims.map((claim) => {
              const canConfirm = claim.status === 'pending' || claim.status === 'eligible';
              return (
                <tr key={claim.claimId}>
                  <td>
                    <code>{claim.claimCode}</code>
                  </td>
                  <td>{claim.playerName}</td>
                  <td>{claim.rewardName}</td>
                  <td>
                    <span className={`booth-status booth-status-${claim.status}`}>{claim.status}</span>
                  </td>
                  <td>
                    {canConfirm ? (
                      <button
                        type="button"
                        className="booth-btn booth-btn-primary"
                        disabled={busyClaimId === claim.claimId}
                        onClick={() => onConfirmClaim(claim.claimId)}
                      >
                        {busyClaimId === claim.claimId ? 'Confirming...' : 'Confirm Handover'}
                      </button>
                    ) : (
                      <span className="booth-muted">—</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </section>
  );
}
