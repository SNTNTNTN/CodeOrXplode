import { useEffect, useState, type FormEvent } from 'react';
import type {
  NewRewardInput,
  RewardClaim,
  RewardInventorySummary,
  RewardPolicyUpdate,
} from '../booth-contract';
import {
  validateRewardPolicyUpdate,
  type ValidationErrors,
} from '../settings-validation';
import { computeWindowQuotas } from './reward-quota';

interface RewardItemDraft {
  readonly rewardId: string;
  readonly name: string;
  readonly tier: string;
  readonly initialStock: string;
  readonly thresholdDescription: string;
  readonly enabled: boolean;
}

export interface RewardsOverviewProps {
  readonly inventory: RewardInventorySummary | null;
  readonly claims: readonly RewardClaim[];
  readonly onCreateReward?: (input: NewRewardInput) => Promise<void>;
  readonly onUpdatePolicy?: (update: RewardPolicyUpdate) => Promise<void>;
  readonly onConfirmClaim: (claimId: string) => void;
  readonly busyClaimId: string | null;
}

export function RewardsOverview({
  inventory,
  claims,
  onCreateReward,
  onUpdatePolicy,
  onConfirmClaim,
  busyClaimId,
}: RewardsOverviewProps) {
  const [durationHours, setDurationHours] = useState('24');
  const [totalWindows, setTotalWindows] = useState('6');
  const [itemDrafts, setItemDrafts] = useState<readonly RewardItemDraft[]>([]);
  const [fieldErrors, setFieldErrors] = useState<ValidationErrors>({});
  const [savingPolicy, setSavingPolicy] = useState(false);
  const [policySavedMessage, setPolicySavedMessage] = useState<string | null>(null);

  const [newName, setNewName] = useState('');
  const [newTier, setNewTier] = useState('standard');
  const [newStock, setNewStock] = useState('10');
  const [newMaxScoreSeconds, setNewMaxScoreSeconds] = useState('');
  const [newThreshold, setNewThreshold] = useState('');
  const [creatingReward, setCreatingReward] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [createSuccess, setCreateSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (!inventory) {
      return;
    }
    setDurationHours(String(Math.max(1, Math.round(inventory.windows.eventDurationMs / (60 * 60 * 1000)))));
    setTotalWindows(String(inventory.windows.totalWindows));
    setItemDrafts(
      inventory.items.map((item) => ({
        rewardId: item.rewardId,
        name: item.name,
        tier: item.tier,
        initialStock: String(item.initialStock),
        thresholdDescription: item.thresholdDescription,
        enabled: item.enabled,
      })),
    );
    setFieldErrors({});
  }, [inventory]);

  if (!inventory) {
    return (
      <section className="booth-section">
        <p className="booth-muted">Loading reward inventory...</p>
      </section>
    );
  }

  const windowHours = Math.round(inventory.windows.windowDurationMs / (60 * 60 * 1000));
  const previewWindows = Math.max(1, Number(totalWindows) || 1);

  function updateDraft(rewardId: string, patch: Partial<Omit<RewardItemDraft, 'rewardId'>>) {
    setItemDrafts((current) =>
      current.map((item) => (item.rewardId === rewardId ? { ...item, ...patch } : item)),
    );
  }

  async function handleCreateReward(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!onCreateReward) {
      return;
    }
    setCreateError(null);
    setCreateSuccess(null);

    const trimmedName = newName.trim();
    if (!trimmedName || trimmedName.length > 48) {
      setCreateError('Reward name must be 1 to 48 characters.');
      return;
    }

    const stock = Number(newStock);
    if (!Number.isSafeInteger(stock) || stock < 0) {
      setCreateError('Initial stock must be a non-negative integer.');
      return;
    }

    let maxScoreMs: number | null = null;
    if (newMaxScoreSeconds.trim()) {
      const seconds = Number(newMaxScoreSeconds);
      if (!Number.isFinite(seconds) || seconds <= 0) {
        setCreateError('Max score threshold must be a positive number of seconds.');
        return;
      }
      maxScoreMs = Math.round(seconds * 1000);
    }

    try {
      setCreatingReward(true);
      const fallbackThreshold =
        maxScoreMs !== null
          ? `Solved round with score ≤ ${Math.round(maxScoreMs / 1000)}s`
          : 'Any solved round';
      await onCreateReward({
        name: trimmedName,
        tier: newTier,
        initialStock: stock,
        maxScoreMs,
        thresholdDescription: newThreshold.trim() || fallbackThreshold,
        enabled: true,
      });
      setNewName('');
      setNewStock('10');
      setNewMaxScoreSeconds('');
      setNewThreshold('');
      setCreateSuccess(`Added reward "${trimmedName}".`);
    } catch (error) {
      setCreateError(error instanceof Error ? error.message : 'Failed to create reward');
    } finally {
      setCreatingReward(false);
    }
  }

  async function handleSavePolicy(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!onUpdatePolicy) {
      return;
    }
    setPolicySavedMessage(null);

    const payload: RewardPolicyUpdate = {
      eventDurationMs: Math.round(Number(durationHours) * 60 * 60 * 1000),
      totalWindows: Number(totalWindows),
      items: itemDrafts.map((item) => ({
        rewardId: item.rewardId,
        initialStock: Number(item.initialStock),
        thresholdDescription: item.thresholdDescription.trim(),
        enabled: item.enabled,
      })),
    };

    const errors = validateRewardPolicyUpdate(payload);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      return;
    }

    try {
      setSavingPolicy(true);
      await onUpdatePolicy(payload);
      setPolicySavedMessage('Reward policy and per-window quotas updated.');
    } finally {
      setSavingPolicy(false);
    }
  }

  return (
    <div className="booth-stack">
      <section className="booth-section">
        <div className="booth-section-header">
          <h2>Rewards &amp; Inventory</h2>
          <span className="booth-pill">
            Window {inventory.windows.currentWindowIndex + 1} / {inventory.windows.totalWindows} ({windowHours}h)
          </span>
        </div>

        {inventory.items.length === 0 ? (
          <p className="booth-muted">No rewards configured for this event yet.</p>
        ) : (
          <div className="booth-card-grid">
            {inventory.items.map((item) => {
              const isUnavailable = item.availability === 'unavailable';
              return (
                <article key={item.rewardId} className="booth-card">
                  <div className="booth-card-top">
                    <strong>{item.name}</strong>
                    <div className="booth-inline-actions">
                      <span className={`booth-badge booth-badge-${item.tier}`}>{item.tier}</span>
                      {isUnavailable ? (
                        <span className="booth-status booth-status-unavailable">Unavailable</span>
                      ) : null}
                    </div>
                  </div>
                  <p className="booth-muted">
                    {item.thresholdDescription || 'Any solved round'}
                    {item.maxScoreMs != null ? ` (≤ ${Math.round(item.maxScoreMs / 1000)}s)` : ''}
                  </p>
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
                        {isUnavailable
                          ? 'Unavailable'
                          : `${item.currentWindowRemaining} / ${item.currentWindowQuota}`}
                      </dd>
                    </div>
                    <div>
                      <dt>Carryover</dt>
                      <dd>+{item.carryoverFromPrevious}</dd>
                    </div>
                  </dl>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {onCreateReward ? (
        <section className="booth-section">
          <h2>Add Reward</h2>
          <p className="booth-muted">
            Create a physical reward tier for the active event. Optional max score restricts eligibility to faster
            defuses.
          </p>

          {createError ? (
            <div className="booth-error" role="alert">
              {createError}
            </div>
          ) : null}
          {createSuccess ? <div className="booth-success">{createSuccess}</div> : null}

          <form className="booth-form" onSubmit={(event) => void handleCreateReward(event)}>
            <div className="booth-form-grid">
              <label className="booth-field">
                <span>Reward Name</span>
                <input
                  type="text"
                  className="booth-input"
                  placeholder="e.g. JetBrains Hoodie"
                  value={newName}
                  onChange={(event) => setNewName(event.target.value)}
                />
              </label>

              <label className="booth-field">
                <span>Tier</span>
                <select
                  className="booth-input"
                  value={newTier}
                  onChange={(event) => setNewTier(event.target.value)}
                >
                  <option value="gold">gold</option>
                  <option value="silver">silver</option>
                  <option value="bronze">bronze</option>
                  <option value="standard">standard</option>
                </select>
              </label>

              <label className="booth-field">
                <span>Initial Stock</span>
                <input
                  type="number"
                  className="booth-input"
                  min={0}
                  value={newStock}
                  onChange={(event) => setNewStock(event.target.value)}
                />
              </label>

              <label className="booth-field">
                <span>Max Score (seconds, optional)</span>
                <input
                  type="number"
                  className="booth-input"
                  min={1}
                  placeholder="Blank = any solved"
                  value={newMaxScoreSeconds}
                  onChange={(event) => setNewMaxScoreSeconds(event.target.value)}
                />
              </label>

              <label className="booth-field">
                <span>Eligibility Rule / Threshold</span>
                <input
                  type="text"
                  className="booth-input"
                  placeholder="e.g. Any solved round"
                  value={newThreshold}
                  onChange={(event) => setNewThreshold(event.target.value)}
                />
              </label>
            </div>

            <div className="booth-actions">
              <button type="submit" className="booth-btn booth-btn-primary" disabled={creatingReward}>
                {creatingReward ? 'Adding Reward...' : 'Add Reward'}
              </button>
            </div>
          </form>
        </section>
      ) : null}

      {onUpdatePolicy ? (
        <section className="booth-section">
          <h2>Quota &amp; Policy Configuration</h2>
          <p className="booth-muted">
            Stock splits evenly across windows (remainder distributed to earlier windows). Unused past quotas carry
            forward; future windows are never consumed early.
          </p>

          {policySavedMessage ? <div className="booth-success">{policySavedMessage}</div> : null}

          <form className="booth-form" onSubmit={handleSavePolicy}>
            <div className="booth-form-grid">
              <label className="booth-field">
                <span>Event Duration (hours)</span>
                <input
                  type="number"
                  className="booth-input"
                  min={1}
                  max={168}
                  value={durationHours}
                  onChange={(event) => setDurationHours(event.target.value)}
                />
                {fieldErrors.eventDurationMs ? (
                  <span className="booth-field-error">{fieldErrors.eventDurationMs}</span>
                ) : null}
              </label>

              <label className="booth-field">
                <span>Number of Time Windows</span>
                <input
                  type="number"
                  className="booth-input"
                  min={1}
                  max={48}
                  value={totalWindows}
                  onChange={(event) => setTotalWindows(event.target.value)}
                />
                {fieldErrors.totalWindows ? (
                  <span className="booth-field-error">{fieldErrors.totalWindows}</span>
                ) : null}
              </label>
            </div>

            <div className="booth-stack">
              {itemDrafts.map((item) => {
                const quotas = computeWindowQuotas(Number(item.initialStock) || 0, previewWindows);
                return (
                  <div key={item.rewardId} className="booth-card">
                    <div className="booth-card-top">
                      <strong>{item.name}</strong>
                      <label className="booth-checkbox">
                        <input
                          type="checkbox"
                          checked={item.enabled}
                          onChange={(event) => updateDraft(item.rewardId, { enabled: event.target.checked })}
                        />
                        <span>Enabled</span>
                      </label>
                    </div>

                    <div className="booth-form-grid">
                      <label className="booth-field">
                        <span>Initial Stock</span>
                        <input
                          type="number"
                          className="booth-input"
                          min={0}
                          value={item.initialStock}
                          onChange={(event) => updateDraft(item.rewardId, { initialStock: event.target.value })}
                        />
                        {fieldErrors[`stock:${item.rewardId}`] ? (
                          <span className="booth-field-error">{fieldErrors[`stock:${item.rewardId}`]}</span>
                        ) : null}
                      </label>

                      <label className="booth-field">
                        <span>Eligibility Rule / Threshold</span>
                        <input
                          type="text"
                          className="booth-input"
                          value={item.thresholdDescription}
                          onChange={(event) =>
                            updateDraft(item.rewardId, { thresholdDescription: event.target.value })
                          }
                        />
                        {fieldErrors[`threshold:${item.rewardId}`] ? (
                          <span className="booth-field-error">{fieldErrors[`threshold:${item.rewardId}`]}</span>
                        ) : null}
                      </label>
                    </div>

                    <p className="booth-muted">
                      Per-window release schedule: <code>[{quotas.join(', ')}]</code>
                    </p>
                  </div>
                );
              })}
            </div>

            <div className="booth-actions">
              <button type="submit" className="booth-btn booth-btn-primary" disabled={savingPolicy}>
                {savingPolicy ? 'Saving Policy...' : 'Save Reward Policy'}
              </button>
            </div>
          </form>
        </section>
      ) : null}

      <section className="booth-section">
        <h2>Reward Claims &amp; Handover</h2>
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
                        <span className="booth-muted">
                          {claim.status === 'claimed' ? 'Handed over' : 'Unavailable'}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
