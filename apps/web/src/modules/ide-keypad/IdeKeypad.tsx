import { ModuleContainer, THEME } from '@codeorxplode/ui';
import type { KeypadOutcome } from '../../../../../packages/game-engine/modules/ide-keypad/round.js';
import { IDE_NAMES, type IdeButton, type IdeKeypadState } from '../../../../../packages/game-engine/modules/ide-keypad/rules.js';
import { IdeLogo } from './IdeLogo.js';

const PANEL_COLOR = '#c9c2ae';
const KEY_COLOR = '#ece6d4';
const BADGE_COLOR = '#c62828';
const OUTCOME_LABELS: Readonly<Record<KeypadOutcome, string>> = {
  correct: 'Correct button',
  strike: 'Wrong button · strike added',
  rejected: 'Press rejected',
};

export interface IdeKeypadProps {
  readonly publicState: IdeKeypadState;
  readonly onAction: (button: IdeButton) => void;
  readonly outcome?: KeypadOutcome;
  readonly disabled?: boolean;
  readonly pending?: boolean;
}

function getStatus(solved: boolean, pending: boolean, outcome: KeypadOutcome | undefined) {
  if (solved) return <span style={{ color: THEME.success }}>Keypad solved</span>;
  if (pending) return 'Checking button…';
  if (outcome) return <span style={{ color: outcome === 'strike' ? THEME.danger : undefined }}>{OUTCOME_LABELS[outcome]}</span>;
  return 'Read the serial on the Bottom face, then press the logos in order';
}

export function IdeKeypad({ publicState, onAction, outcome, disabled = false, pending = false }: IdeKeypadProps) {
  const { buttons, pressed, solved } = publicState;
  const locked = disabled || pending || solved;

  return (
    <ModuleContainer label="IDE Keypad" title="IDE Keypad" status={getStatus(solved, pending, outcome)}>
      <div style={{ display: 'grid', justifyItems: 'center', padding: 16 }}>
        <div style={{
          position: 'relative', display: 'grid', justifyItems: 'center', gap: 14, padding: '18px 22px 22px',
          borderRadius: 10, background: PANEL_COLOR, boxShadow: 'inset 0 0 0 3px rgba(0, 0, 0, 0.25)',
        }}>
          <div aria-hidden="true" style={{
            padding: '2px 14px', borderRadius: 4, background: BADGE_COLOR, color: '#fff',
            fontFamily: THEME.fontMono, fontWeight: 800, letterSpacing: 2, fontSize: 14,
            boxShadow: '0 2px 0 rgba(0, 0, 0, 0.35)',
          }}>IDE</div>
          <div role="group" aria-label="IDE buttons" style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 12 }}>
            {buttons.map((button) => {
              const lit = pressed.includes(button);
              return (
                <button
                  key={button}
                  type="button"
                  data-ide={button}
                  aria-label={IDE_NAMES[button]}
                  aria-pressed={lit}
                  disabled={locked || lit}
                  onClick={() => onAction(button)}
                  style={{
                    width: 'min(34vw, 128px)', aspectRatio: '1', display: 'grid', gridTemplateRows: 'auto 1fr',
                    justifyItems: 'center', alignItems: 'center', gap: 4, padding: 8, borderRadius: 8,
                    background: KEY_COLOR, border: '2px solid rgba(0, 0, 0, 0.45)',
                    boxShadow: lit ? 'inset 0 3px 6px rgba(0, 0, 0, 0.35)' : '0 4px 0 rgba(0, 0, 0, 0.4)',
                    transform: lit ? 'translateY(3px)' : undefined,
                    opacity: 1,
                    cursor: locked || lit ? 'default' : 'pointer',
                  }}
                >
                  <span aria-hidden="true" style={{
                    width: 36, height: 8, borderRadius: 4, border: '1px solid rgba(0, 0, 0, 0.5)',
                    background: lit ? THEME.success : '#2b2b2b', boxShadow: lit ? `0 0 8px ${THEME.success}` : undefined,
                  }} />
                  <IdeLogo ide={button} size={64} />
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </ModuleContainer>
  );
}
