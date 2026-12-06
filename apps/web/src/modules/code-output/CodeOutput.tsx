import { useState, type FormEvent } from 'react';
import { MIN_TOUCH_TARGET_PX, ModuleContainer, THEME } from '@codeorxplode/ui';
import type { CodeOutputOutcome } from '../../../../../packages/game-engine/modules/code-output/round.js';
import {
  isWord, MAX_WORD_LENGTH, normalizeWord, type CodeOutputState,
} from '../../../../../packages/game-engine/modules/code-output/rules.js';
import { CodeScreen } from './CodeScreen.js';

const OUTCOME_LABELS: Readonly<Record<CodeOutputOutcome, string>> = {
  solved: 'Correct word',
  strike: 'Wrong word · strike added',
  rejected: 'That word is not in the manual',
};

export interface CodeOutputProps {
  readonly publicState: CodeOutputState;
  readonly onAction: (word: string) => void;
  readonly outcome?: CodeOutputOutcome;
  readonly disabled?: boolean;
  readonly pending?: boolean;
}

function getStatus(solved: boolean, pending: boolean, outcome: CodeOutputOutcome | undefined) {
  if (solved) return <span style={{ color: THEME.success }}>{OUTCOME_LABELS.solved}</span>;
  if (pending) return 'Checking word…';
  if (outcome) return <span style={{ color: outcome === 'strike' ? THEME.danger : undefined }}>{OUTCOME_LABELS[outcome]}</span>;
  return 'What does this program print? Look the output up in the manual';
}

export function CodeOutput({ publicState, onAction, outcome, disabled = false, pending = false }: CodeOutputProps) {
  const { code, lines, solved } = publicState;
  const [value, setValue] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const word = normalizeWord(value);
  const locked = disabled || pending || solved;
  const canSubmit = !locked && isWord(word);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSubmit) return;
    setSubmitted(true);
    onAction(word);
  }

  return (
    <ModuleContainer
      label="Code Output"
      title="Code Output"
      status={getStatus(solved, pending, submitted ? outcome : undefined)}
      controls={
        <form onSubmit={handleSubmit} style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) auto', gap: 8 }}>
          <input
            aria-label="Word from the manual"
            value={value}
            disabled={locked}
            maxLength={MAX_WORD_LENGTH}
            autoComplete="off"
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            placeholder="TYPE THE WORD"
            onChange={(event) => {
              setSubmitted(false);
              setValue(event.target.value.replace(/[^A-Za-z]/g, ''));
            }}
            style={{
              minWidth: 0, minHeight: MIN_TOUCH_TARGET_PX, padding: '0 12px', borderRadius: 8,
              border: `2px solid ${THEME.border}`, background: '#1e1f22', color: '#a6e35a',
              fontFamily: THEME.fontMono, fontSize: 18, fontWeight: 700, letterSpacing: 2, textTransform: 'uppercase',
            }}
          />
          <button type="submit" disabled={!canSubmit} style={{
            minWidth: 110, minHeight: MIN_TOUCH_TARGET_PX, borderRadius: 8, fontWeight: 700, letterSpacing: 2,
            color: THEME.text, background: THEME.surfaceRaised, border: `2px solid ${THEME.border}`,
            cursor: canSubmit ? 'pointer' : 'not-allowed',
          }}>SUBMIT</button>
        </form>
      }
    >
      <div style={{ width: '100%', padding: 12, boxSizing: 'border-box' }}>
        <CodeScreen code={code} lines={lines} />
      </div>
    </ModuleContainer>
  );
}
