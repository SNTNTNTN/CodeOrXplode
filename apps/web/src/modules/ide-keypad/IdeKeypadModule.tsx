import type { KeypadOutcome } from '../../../../../packages/game-engine/modules/ide-keypad/round.js';
import { readIdeKeypadState } from '../../../../../packages/game-engine/modules/ide-keypad/rules.js';
import type { ModuleOutcome, ModuleViewProps } from '../registry.js';
import { IdeKeypad } from './IdeKeypad.js';

const KEYPAD_OUTCOMES: Readonly<Record<ModuleOutcome, KeypadOutcome>> = {
  hit: 'correct',
  miss: 'strike',
  rejected: 'rejected',
};

export function IdeKeypadModule({ publicState, onAction, lastAttempt, pending, disabled }: ModuleViewProps) {
  const state = readIdeKeypadState(publicState);
  if (!state) {
    return <p role="alert">IDE Keypad state is not available.</p>;
  }
  return (
    <IdeKeypad
      publicState={state}
      onAction={onAction}
      outcome={lastAttempt ? KEYPAD_OUTCOMES[lastAttempt.outcome] : undefined}
      pending={pending}
      disabled={disabled}
    />
  );
}
