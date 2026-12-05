import { useState, type CSSProperties } from 'react';
import { ModuleContainer, THEME } from '@codeorxplode/ui';
import type { LockOutcome } from '../../../../../packages/game-engine/modules/letter-lock/round.js';
import type { LetterLockState } from '../../../../../packages/game-engine/modules/letter-lock/rules.js';

const LCD_GREEN = '#a6e35a';
const LCD_INK = '#1d2a10';
const OUTCOME_LABELS: Record<LockOutcome, string> = {
  solved: 'Lock opened',
  strike: 'Wrong word · strike added',
  rejected: 'Word rejected',
};

export interface LetterLockProps {
  readonly publicState: LetterLockState;
  readonly onAction: (word: string) => void;
  readonly outcome?: LockOutcome;
  readonly disabled?: boolean;
  readonly pending?: boolean;
}

const ARROW_STYLE: CSSProperties = {
  width: 52, minHeight: 44, padding: 0, borderRadius: 8, fontSize: 18, lineHeight: 1,
  color: THEME.text, background: THEME.surfaceRaised, border: `1px solid ${THEME.border}`, cursor: 'pointer',
};

function LetterLockControls({ publicState, onAction, outcome, disabled, pending }: LetterLockProps) {
  const { code, slots, start, solved } = publicState;
  const [positions, setPositions] = useState<readonly number[]>(start);
  const [submitted, setSubmitted] = useState(false);
  const locked = disabled || pending || solved;
  const word = slots.map((letters, slot) => letters[positions[slot]!]!).join('');
  const shownOutcome = solved ? 'solved' : submitted && !pending ? outcome : undefined;

  function turn(slot: number, step: number) {
    setSubmitted(false);
    setPositions((previous) => previous.map((position, index) => {
      const count = slots[index]!.length;
      return index === slot ? (position + step + count) % count : position;
    }));
  }

  return (
    <ModuleContainer
      label="Letter Lock"
      title="Letter Lock"
      status={shownOutcome
        ? <span style={{ color: shownOutcome === 'solved' ? THEME.success : shownOutcome === 'strike' ? THEME.danger : undefined }}>
          {OUTCOME_LABELS[shownOutcome]}
        </span>
        : pending ? 'Checking word…' : `Answer question ${code} from the manual`}
      controls={
        <button type="button" disabled={locked} onClick={() => {
          setSubmitted(true);
          onAction(word);
        }} style={{
          justifySelf: 'center', minWidth: 160, minHeight: 48, borderRadius: 24, fontWeight: 700, letterSpacing: 2,
          color: THEME.text, background: THEME.surfaceRaised, border: `2px solid ${THEME.border}`,
          cursor: locked ? 'not-allowed' : 'pointer',
        }}>SUBMIT</button>
      }
    >
      <div style={{ display: 'grid', justifyItems: 'center', gap: 10, padding: 16 }}>
        <div aria-label={`Question ${code}`} style={{
          fontFamily: THEME.fontMono, fontWeight: 700, letterSpacing: 2, padding: '4px 12px', borderRadius: 6,
          color: THEME.warning, border: `1px solid ${THEME.border}`,
        }}>QUESTION {code}</div>
        <div role="group" aria-label="Letter cards" style={{ display: 'flex', gap: 6 }}>
          {slots.map((letters, slot) => (
            <div key={slot} style={{ display: 'grid', justifyItems: 'center', gap: 6 }}>
              <button type="button" aria-label={`Previous letter in card ${slot + 1}`} disabled={locked}
                onClick={() => turn(slot, -1)} style={ARROW_STYLE}>▲</button>
              <output aria-label={`Card ${slot + 1}`} style={{
                display: 'grid', placeItems: 'center', width: 52, height: 64, borderRadius: 6,
                fontFamily: THEME.fontMono, fontSize: 34, fontWeight: 700, color: LCD_INK,
                background: LCD_GREEN, boxShadow: 'inset 0 0 0 3px rgba(29, 42, 16, 0.35)',
              }}>{letters[positions[slot]!]}</output>
              <button type="button" aria-label={`Next letter in card ${slot + 1}`} disabled={locked}
                onClick={() => turn(slot, 1)} style={ARROW_STYLE}>▼</button>
            </div>
          ))}
        </div>
      </div>
    </ModuleContainer>
  );
}

export function LetterLock(props: LetterLockProps) {
  const { code, slots, start } = props.publicState;
  return <LetterLockControls key={JSON.stringify([code, slots, start])} {...props} />;
}
