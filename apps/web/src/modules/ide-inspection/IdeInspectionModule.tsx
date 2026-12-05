import type { ChoiceOutcome } from '../../../../../packages/game-engine/modules/ide-inspection/round.js';
import { readIdeInspectionState } from '../../../../../packages/game-engine/modules/ide-inspection/rules.js';
import type { ModuleOutcome, ModuleViewProps } from '../registry.js';
import { IdeInspection } from './IdeInspection.js';

const CHOICE_OUTCOMES: Readonly<Record<ModuleOutcome, ChoiceOutcome>> = {
  hit: 'solved',
  miss: 'strike',
  rejected: 'rejected',
};

export function IdeInspectionModule({ publicState, onAction, lastAttempt, pending, disabled }: ModuleViewProps) {
  const state = readIdeInspectionState(publicState);
  if (!state) {
    return <p role="alert">IDE Inspection state is not available.</p>;
  }
  return (
    <IdeInspection
      publicState={state}
      onAction={onAction}
      outcome={lastAttempt ? CHOICE_OUTCOMES[lastAttempt.outcome] : undefined}
      pending={pending}
      disabled={disabled}
    />
  );
}
