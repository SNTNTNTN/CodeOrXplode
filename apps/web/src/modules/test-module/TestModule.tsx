import type { ModuleViewProps } from '../registry.js';

const digits = Array.from({ length: 10 }, (_, digit) => digit);

export function TestModule({ publicState, onAction }: ModuleViewProps) {
  const solved = typeof publicState === 'object'
    && publicState !== null
    && 'solved' in publicState
    && publicState.solved === true;

  return (
    <section aria-label="Test Module">
      <p role="status">{solved ? 'Module solved' : 'Choose a digit to submit your guess.'}</p>
      {digits.map((digit) => (
        <button
          key={digit}
          type="button"
          disabled={solved}
          onClick={() => onAction(digit)}
          style={{ minWidth: 44, minHeight: 44 }}
        >
          {digit}
        </button>
      ))}
    </section>
  );
}
