import type { HoldOutcome } from '../../../../../packages/game-engine/modules/hold-button/round.js';
import { readHoldButtonState } from '../../../../../packages/game-engine/modules/hold-button/rules.js';
import type { ModuleOutcome, ModuleViewProps } from '../registry.js';
import { HoldButton } from './HoldButton.js';

const HOLD_OUTCOMES: Readonly<Record<ModuleOutcome, HoldOutcome>> = {
  hit: 'solved',
  miss: 'strike',
  rejected: 'rejected',
};

export function HoldButtonModule({ publicState, onAction, lastAttempt, pending, disabled, remainingMs }: ModuleViewProps) {
  const state = readHoldButtonState(publicState);
  if (!state || remainingMs === undefined) {
    return <p role="alert">Hold Button state is not available.</p>;
  }
  return (
    <HoldButton
      publicState={state}
      remainingMs={remainingMs}
      onAction={onAction}
      outcome={lastAttempt ? HOLD_OUTCOMES[lastAttempt.outcome] : undefined}
      pending={pending}
      disabled={disabled}
    />
  );
}
