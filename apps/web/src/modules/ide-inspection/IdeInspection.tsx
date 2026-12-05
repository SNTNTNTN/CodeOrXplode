import { useEffect, useState } from 'react';
import { ModuleContainer, THEME } from '@codeorxplode/ui';
import type { ChoiceOutcome } from '../../../../../packages/game-engine/modules/ide-inspection/round.js';
import type { IdeInspectionState, OptionId } from '../../../../../packages/game-engine/modules/ide-inspection/rules.js';

const OUTCOME_LABELS: Record<ChoiceOutcome, string> = {
  solved: 'Quick Fix applied',
  strike: 'Wrong fix · strike added',
  rejected: 'Choice rejected',
};

export interface IdeInspectionProps {
  readonly publicState: IdeInspectionState;
  readonly onAction: (optionId: OptionId) => void;
  readonly outcome?: ChoiceOutcome;
  readonly disabled?: boolean;
  readonly pending?: boolean;
}

function CodeSample({ code, line }: Pick<IdeInspectionState, 'code' | 'line'>) {
  return (
    <pre style={{
      width: '100%', margin: 0, padding: 12, overflowX: 'auto', textAlign: 'left',
      fontFamily: THEME.fontMono, fontSize: 14, lineHeight: 1.6, color: THEME.text,
    }}>
      {code.map((text, index) => (
        <code key={index} aria-current={index === line ? 'true' : undefined} style={{
          display: 'block', whiteSpace: 'pre', paddingInline: 4, borderRadius: 4,
          background: index === line ? 'rgba(242, 197, 92, 0.16)' : undefined,
          textDecoration: index === line ? `wavy underline ${THEME.warning}` : undefined,
          textUnderlineOffset: 4,
        }}>{text}</code>
      ))}
    </pre>
  );
}

function IdeInspectionControls({ publicState, onAction, outcome, disabled, pending }: IdeInspectionProps) {
  const { language, finding, code, line, target, options, solved } = publicState;
  const [lastChoice, setLastChoice] = useState<OptionId>();
  const [wrongChoices, setWrongChoices] = useState<readonly OptionId[]>([]);
  const locked = disabled || pending || solved;
  const shownOutcome = solved ? 'solved' : lastChoice && !pending ? outcome : undefined;

  useEffect(() => {
    if (outcome === 'strike' && !pending && lastChoice) {
      setWrongChoices((previous) => previous.includes(lastChoice) ? previous : [...previous, lastChoice]);
    }
  }, [outcome, pending, lastChoice]);

  return (
    <ModuleContainer
      label="IDE Inspection"
      title={`Inspection · ${language}`}
      status={shownOutcome
        ? <span style={{ color: shownOutcome === 'solved' ? THEME.success : shownOutcome === 'strike' ? THEME.danger : undefined }}>
          {OUTCOME_LABELS[shownOutcome]}
        </span>
        : pending ? 'Checking fix…' : 'Pick the Quick Fix'}
      controls={
        <>
          <p style={{ margin: 0, display: 'flex', gap: 8, alignItems: 'flex-start' }}>
            <span aria-hidden="true" style={{ color: THEME.warning }}>⚠</span>
            <span>{finding}</span>
          </p>
          <p style={{ margin: 0, color: THEME.textMuted }}>
            Replace <code style={{ fontFamily: THEME.fontMono, color: THEME.text }}>{target}</code> with:
          </p>
          <div role="group" aria-label="Quick Fix options" style={{ display: 'grid', gap: 8 }}>
            {options.map(({ id, code: replacement }) => {
              const wrong = wrongChoices.includes(id);
              return (
                <button key={id} type="button" disabled={locked || wrong}
                  aria-label={`Replace with ${replacement}`}
                  onClick={() => {
                    setLastChoice(id);
                    onAction(id);
                  }}
                  style={{
                    width: '100%', padding: '10px 12px', textAlign: 'left', borderRadius: 8,
                    fontFamily: THEME.fontMono, fontSize: 15, overflowWrap: 'anywhere',
                    color: THEME.text, background: THEME.surfaceRaised,
                    border: `1px solid ${wrong ? THEME.danger : THEME.border}`,
                    textDecoration: wrong ? 'line-through' : undefined,
                    cursor: locked || wrong ? 'not-allowed' : 'pointer',
                  }}>
                  {replacement}
                </button>
              );
            })}
          </div>
        </>
      }
    >
      <CodeSample code={code} line={line} />
    </ModuleContainer>
  );
}

export function IdeInspection(props: IdeInspectionProps) {
  const { finding, code, options } = props.publicState;
  return <IdeInspectionControls key={JSON.stringify([finding, code, options])} {...props} />;
}
