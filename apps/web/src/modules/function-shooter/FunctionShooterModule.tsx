import { readFunctionShooterState } from '../../../../../packages/game-engine/modules/function-shooter/rules.js';
import type { ModuleViewProps } from '../registry.js';
import { FunctionShooter } from './FunctionShooter.js';

export function FunctionShooterModule({ publicState, onAction, lastAttempt, pending, disabled }: ModuleViewProps) {
  const state = readFunctionShooterState(publicState);
  if (!state) {
    return <p role="alert">Function Shooter state is not available.</p>;
  }
  return (
    <FunctionShooter
      publicState={state}
      onAction={onAction}
      outcome={lastAttempt?.outcome}
      outcomeKey={lastAttempt?.at}
      pending={pending}
      disabled={disabled}
    />
  );
}
