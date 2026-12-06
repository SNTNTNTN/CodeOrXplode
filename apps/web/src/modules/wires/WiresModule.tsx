import type { WiresOutcome } from '../../../../../packages/game-engine/modules/wires/round.js';
import { readWiresState } from '../../../../../packages/game-engine/modules/wires/rules.js';
import type { ModuleOutcome, ModuleViewProps } from '../registry.js';
import { Wires } from './Wires.js';

const WIRE_OUTCOMES: Readonly<Record<ModuleOutcome, WiresOutcome>> = {
  hit: 'solved',
  miss: 'strike',
  rejected: 'rejected',
};

export function WiresModule({ publicState, onAction, lastAttempt, pending, disabled }: ModuleViewProps) {
  const state = readWiresState(publicState);
  if (!state) {
    return <p role="alert">Wires state is not available.</p>;
  }
  return (
    <Wires
      publicState={state}
      onAction={onAction}
      outcome={lastAttempt ? WIRE_OUTCOMES[lastAttempt.outcome] : undefined}
      pending={pending}
      disabled={disabled}
    />
  );
}
