import type { CodeOutputOutcome } from '../../../../../packages/game-engine/modules/code-output/round.js';
import { readCodeOutputState } from '../../../../../packages/game-engine/modules/code-output/rules.js';
import type { ModuleOutcome, ModuleViewProps } from '../registry.js';
import { CodeOutput } from './CodeOutput.js';

const CODE_OUTCOMES: Readonly<Record<ModuleOutcome, CodeOutputOutcome>> = {
  hit: 'solved',
  miss: 'strike',
  rejected: 'rejected',
};

export function CodeOutputModule({ publicState, onAction, lastAttempt, pending, disabled }: ModuleViewProps) {
  const state = readCodeOutputState(publicState);
  if (!state) {
    return <p role="alert">Code Output state is not available.</p>;
  }
  return (
    <CodeOutput
      publicState={state}
      onAction={onAction}
      outcome={lastAttempt ? CODE_OUTCOMES[lastAttempt.outcome] : undefined}
      pending={pending}
      disabled={disabled}
    />
  );
}
