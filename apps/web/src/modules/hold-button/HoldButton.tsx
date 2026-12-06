import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { ModuleContainer, THEME } from '@codeorxplode/ui';
import type { HoldOutcome } from '../../../../../packages/game-engine/modules/hold-button/round.js';
import {
  getShownSeconds, type HoldButtonState, type HoldRelease,
} from '../../../../../packages/game-engine/modules/hold-button/rules.js';
import { formatRemainingTime } from '../../game/round/game-round.js';

const BUTTON_COLOR = '#d32f2f';
const STRIP_COLOR = '#4fc3f7';
const RELEASE_KEYS = new Set([' ', 'Enter']);
const OUTCOME_LABELS: Readonly<Record<HoldOutcome, string>> = {
  solved: 'Released on time',
  strike: 'Wrong moment · strike added',
  rejected: 'Release not counted, try again',
};

export interface HoldButtonProps {
  readonly publicState: HoldButtonState;
  readonly remainingMs: number;
  readonly onAction: (release: HoldRelease) => void;
  readonly outcome?: HoldOutcome;
  readonly disabled?: boolean;
  readonly pending?: boolean;
}

function getStatus(solved: boolean, holding: boolean, pending: boolean, outcome: HoldOutcome | undefined) {
  if (solved) return <span style={{ color: THEME.success }}>{OUTCOME_LABELS.solved}</span>;
  if (holding) return 'Holding… let go at the right moment';
  if (pending) return 'Checking release…';
  if (outcome) return <span style={{ color: outcome === 'strike' ? THEME.danger : undefined }}>{OUTCOME_LABELS[outcome]}</span>;
  return 'Press and hold the button, then let go on the right timer digit';
}

export function HoldButton({ publicState, remainingMs, onAction, outcome, disabled = false, pending = false }: HoldButtonProps) {
  const { label, solved } = publicState;
  const [holding, setHolding] = useState(false);
  const holdingRef = useRef(false);
  const locked = disabled || pending || solved;
  const clock = formatRemainingTime(remainingMs);

  function setHold(value: boolean) {
    holdingRef.current = value;
    setHolding(value);
  }

  function startHold() {
    if (!locked) setHold(true);
  }

  function release() {
    if (!holdingRef.current) return;
    setHold(false);
    if (!locked) onAction({ shownSeconds: getShownSeconds(remainingMs) });
  }

  function handlePointerDown(event: PointerEvent<HTMLButtonElement>) {
    if (locked) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    startHold();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (!RELEASE_KEYS.has(event.key)) return;
    event.preventDefault();
    if (!event.repeat) startHold();
  }

  function handleKeyUp(event: KeyboardEvent<HTMLButtonElement>) {
    if (!RELEASE_KEYS.has(event.key)) return;
    event.preventDefault();
    release();
  }

  return (
    <ModuleContainer label="Hold Button" title="Hold Button" status={getStatus(solved, holding, pending, outcome)}>
      <div style={{ display: 'grid', justifyItems: 'center', gap: 16, padding: 16 }}>
        <time
          aria-label="Time remaining"
          aria-live="off"
          data-hold-clock={clock}
          style={{
            padding: '6px 16px', borderRadius: 8, background: '#111', border: `2px solid ${THEME.border}`,
            color: '#ff5252', fontFamily: THEME.fontMono, fontSize: 40, fontWeight: 800, letterSpacing: 4,
            textShadow: '0 0 10px rgba(255, 82, 82, 0.6)',
          }}
        >
          {clock}
        </time>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <button
            type="button"
            data-hold-button={label}
            aria-label={`Hold button labelled ${label}`}
            aria-pressed={holding}
            disabled={locked}
            onPointerDown={handlePointerDown}
            onPointerUp={release}
            onPointerCancel={() => setHold(false)}
            onLostPointerCapture={release}
            onKeyDown={handleKeyDown}
            onKeyUp={handleKeyUp}
            onBlur={() => setHold(false)}
            onContextMenu={(event) => event.preventDefault()}
            style={{
              width: 'min(56vw, 200px)', aspectRatio: '1', borderRadius: '50%', padding: 12,
              display: 'grid', placeItems: 'center', touchAction: 'none', userSelect: 'none', WebkitUserSelect: 'none', WebkitTouchCallout: 'none',
              background: `radial-gradient(circle at 35% 30%, #ff8a80, ${BUTTON_COLOR} 55%, #8e0000)`,
              border: '6px solid #2b2b2b',
              boxShadow: holding ? 'inset 0 6px 14px rgba(0, 0, 0, 0.55)' : '0 8px 0 #1a1a1a, 0 10px 18px rgba(0, 0, 0, 0.5)',
              transform: holding ? 'translateY(6px)' : undefined,
              color: '#fff', fontFamily: THEME.fontMono, fontWeight: 800,
              fontSize: label.length > 6 ? 'clamp(16px, 5vw, 22px)' : 'clamp(22px, 7vw, 32px)',
              letterSpacing: 1, textShadow: '0 2px 2px rgba(0, 0, 0, 0.5)',
              opacity: 1, cursor: locked ? 'default' : 'pointer',
            }}
          >
            {label}
          </button>
          <span aria-hidden="true" style={{
            width: 14, height: 'min(40vw, 150px)', borderRadius: 7, border: '2px solid #2b2b2b',
            background: holding ? STRIP_COLOR : '#1e1e1e', boxShadow: holding ? `0 0 14px ${STRIP_COLOR}` : undefined,
          }} />
        </div>
      </div>
    </ModuleContainer>
  );
}
