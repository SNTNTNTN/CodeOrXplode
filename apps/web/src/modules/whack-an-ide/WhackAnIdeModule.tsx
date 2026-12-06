import type { WhackOutcome } from '../../../../../packages/game-engine/modules/whack-an-ide/round.js';
import { readWhackState } from '../../../../../packages/game-engine/modules/whack-an-ide/rules.js';
import type { ModuleOutcome, ModuleViewProps } from '../registry.js';
import { WhackAnIde } from './WhackAnIde.js';

const WHACK_OUTCOMES: Readonly<Record<ModuleOutcome, WhackOutcome>> = {
  hit: 'hit',
  miss: 'strike',
  rejected: 'rejected',
};

export function WhackAnIdeModule({ publicState, onAction, lastAttempt, pending, disabled, active }: ModuleViewProps) {
  const state = readWhackState(publicState);
  if (!state) {
    return <p role="alert">Whack-an-IDE state is not available.</p>;
  }
  return (
    <WhackAnIde
      publicState={state}
      onAction={onAction}
      outcome={lastAttempt ? WHACK_OUTCOMES[lastAttempt.outcome] : undefined}
      active={active}
      pending={pending}
      disabled={disabled}
    />
  );
}
