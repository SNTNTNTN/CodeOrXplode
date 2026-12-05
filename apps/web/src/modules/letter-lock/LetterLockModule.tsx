import type { LockOutcome } from '../../../../../packages/game-engine/modules/letter-lock/round.js';
import { readLetterLockState } from '../../../../../packages/game-engine/modules/letter-lock/rules.js';
import type { ModuleOutcome, ModuleViewProps } from '../registry.js';
import { LetterLock } from './LetterLock.js';

const LOCK_OUTCOMES: Readonly<Record<ModuleOutcome, LockOutcome>> = {
  hit: 'solved',
  miss: 'strike',
  rejected: 'rejected',
};

export function LetterLockModule({ publicState, onAction, lastAttempt, pending, disabled }: ModuleViewProps) {
  const state = readLetterLockState(publicState);
  if (!state) {
    return <p role="alert">Letter Lock state is not available.</p>;
  }
  return (
    <LetterLock
      publicState={state}
      onAction={onAction}
      outcome={lastAttempt ? LOCK_OUTCOMES[lastAttempt.outcome] : undefined}
      pending={pending}
      disabled={disabled}
    />
  );
}
