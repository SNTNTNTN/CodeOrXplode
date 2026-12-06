import type { CSSProperties } from 'react';
import { ModuleContainer, THEME } from '@codeorxplode/ui';
import type { QuestionOutcome } from '../../../../../packages/game-engine/modules/tech-questions/round.js';
import type {
  AnswerPayload, ClientQuestion, TechQuestionsView,
} from '../../../../../packages/game-engine/modules/tech-questions/rules.js';
import { getOptionLabel, type KeyPlatform } from './platform.js';

const ANSWER_MIN_HEIGHT_PX = 56;
const LED_OFF = '#2b2b2b';
const SHAKE_CSS = `
@keyframes cox-tech-questions-shake {
  0%, 100% { transform: translateX(0); }
  20%, 60% { transform: translateX(-8px); }
  40%, 80% { transform: translateX(8px); }
}
.cox-tech-questions-shake { animation: cox-tech-questions-shake 360ms ease-in-out; }
@media (prefers-reduced-motion: reduce) { .cox-tech-questions-shake { animation: none; } }
`;
const CATEGORY_LABELS: Readonly<Record<ClientQuestion['category'], string>> = {
  shortcut: 'SHORTCUT',
  regex: 'REGEX',
  trivia: 'TRIVIA',
};

export interface QuestionFeedback {
  readonly outcome: QuestionOutcome;
  readonly at: number;
}

export interface TechQuestionsProps {
  readonly publicState: TechQuestionsView;
  readonly onSelect: (answer: AnswerPayload) => void;
  readonly platform: KeyPlatform;
  readonly feedback?: QuestionFeedback;
  readonly disabled?: boolean;
  readonly pending?: boolean;
}

function Led({ color, label, size }: { readonly color: string | undefined; readonly label: string; readonly size: number }) {
  return (
    <span role="img" aria-label={label} style={{
      display: 'inline-block', width: size, height: size, borderRadius: '50%', border: '1px solid rgba(0, 0, 0, 0.6)',
      background: color ?? LED_OFF, boxShadow: color ? `0 0 8px ${color}` : 'inset 0 1px 2px rgba(0, 0, 0, 0.6)',
    }} />
  );
}

function getStatus(publicState: TechQuestionsView, pending: boolean, feedback: QuestionFeedback | undefined) {
  if (publicState.solved) return <span style={{ color: THEME.success }}>Module solved</span>;
  if (pending) return 'Checking answer…';
  if (feedback?.outcome === 'strike') return <span style={{ color: THEME.danger }}>Wrong answer · strike added</span>;
  if (feedback?.outcome === 'correct') return <span style={{ color: THEME.success }}>Correct</span>;
  return `Question ${publicState.currentIndex + 1} of ${publicState.questionCount}`;
}

function formatOption(question: ClientQuestion, label: string) {
  return question.category === 'regex' && question.code ? `"${label}"` : label;
}

function answerStyle(question: ClientQuestion, locked: boolean): CSSProperties {
  return {
    minHeight: ANSWER_MIN_HEIGHT_PX, padding: '10px 12px', borderRadius: 8, fontSize: 16, lineHeight: 1.25,
    fontFamily: question.category === 'trivia' ? THEME.fontSans : THEME.fontMono, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere',
    color: THEME.text, background: THEME.surfaceRaised, border: `1px solid ${THEME.border}`,
    cursor: locked ? 'not-allowed' : 'pointer',
  };
}

export function TechQuestions({ publicState, onSelect, platform, feedback, disabled = false, pending = false }: TechQuestionsProps) {
  const { question, questionCount, currentIndex, solved, lastExplanation } = publicState;
  const locked = disabled || pending || solved;
  const shakeKey = feedback?.outcome === 'strike' ? feedback.at : undefined;
  const explanation = feedback?.outcome === 'correct' || solved ? lastExplanation : undefined;

  return (
    <ModuleContainer
      label="Tech Questions"
      title={
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
          <Led color={solved ? THEME.success : THEME.danger} label={solved ? 'Status: solved' : 'Status: armed'} size={14} />
          Tech Questions
        </span>
      }
      status={getStatus(publicState, pending, feedback)}
      controls={question ? (
        <div key={shakeKey} className={shakeKey === undefined ? undefined : 'cox-tech-questions-shake'} role="group"
          aria-label="Answers" style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10 }}>
          {question.options.map((option) => (
            <button key={`${question.id}-${option.id}`} type="button" disabled={locked}
              onClick={() => onSelect({ questionId: question.id, optionId: option.id })}
              style={answerStyle(question, locked)}>
              {formatOption(question, getOptionLabel(option, platform))}
            </button>
          ))}
        </div>
      ) : undefined}
    >
      <style>{SHAKE_CSS}</style>
      <div style={{ display: 'grid', gap: 14, width: '100%', padding: 16, alignSelf: 'stretch', alignContent: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <span style={{ fontFamily: THEME.fontMono, fontSize: 12, letterSpacing: 2, color: THEME.warning }}>
            {question ? CATEGORY_LABELS[question.category] : 'DONE'}
          </span>
          <span role="group" aria-label={`Progress ${currentIndex} of ${questionCount}`} style={{ display: 'flex', gap: 6 }}>
            {Array.from({ length: questionCount }, (_, index) => (
              <Led key={index} size={12} color={index < currentIndex ? THEME.success : undefined}
                label={`Question ${index + 1} ${index < currentIndex ? 'answered' : 'open'}`} />
            ))}
          </span>
        </div>
        {question ? (
          <>
            <p style={{ margin: 0, fontSize: 22, fontWeight: 600, lineHeight: 1.3 }}>{question.text}</p>
            {question.code ? (
              <pre style={{
                margin: 0, padding: '10px 12px', borderRadius: 6, overflowX: 'auto', fontFamily: THEME.fontMono,
                fontSize: 20, color: THEME.warning, background: THEME.surface, border: `1px solid ${THEME.border}`,
              }}><code>{question.code}</code></pre>
            ) : null}
          </>
        ) : (
          <p style={{ margin: 0, fontSize: 22, fontWeight: 600, color: THEME.success }}>All questions answered</p>
        )}
        {explanation ? <p style={{ margin: 0, fontSize: 14, color: THEME.textMuted }}>{explanation}</p> : null}
      </div>
    </ModuleContainer>
  );
}
