import { useEffect, useMemo, useRef } from 'react';
import type { QuestionOutcome } from '../../../../../packages/game-engine/modules/tech-questions/round.js';
import { isAnswerPayload, readTechQuestionsView } from '../../../../../packages/game-engine/modules/tech-questions/rules.js';
import type { ModuleAttempt, ModuleOutcome, ModuleViewProps } from '../registry.js';
import { detectKeyPlatform } from './platform.js';
import { TechQuestions } from './TechQuestions.js';

const QUESTION_OUTCOMES: Readonly<Record<ModuleOutcome, QuestionOutcome>> = {
  hit: 'correct',
  miss: 'strike',
  rejected: 'rejected',
};

export interface AnsweredQuestion {
  readonly questionId: string;
  readonly optionId: string;
  readonly correct: boolean;
}

export interface TechQuestionsCallbacks {
  readonly moduleId?: string;
  readonly onSolved?: () => void;
  readonly onStrike?: () => void;
  readonly onAnswer?: (answer: AnsweredQuestion) => void;
}

function useAttemptCallbacks(lastAttempt: ModuleAttempt | undefined, solved: boolean, callbacks: TechQuestionsCallbacks) {
  const latest = useRef(callbacks);
  latest.current = callbacks;
  const handled = useRef(lastAttempt);

  useEffect(() => {
    if (!lastAttempt || handled.current === lastAttempt) return;
    handled.current = lastAttempt;
    if (lastAttempt.outcome === 'rejected' || !isAnswerPayload(lastAttempt.payload)) return;
    const { questionId, optionId } = lastAttempt.payload;
    const correct = lastAttempt.outcome === 'hit';
    latest.current.onAnswer?.({ questionId, optionId, correct });
    if (!correct) latest.current.onStrike?.();
    if (correct && solved) latest.current.onSolved?.();
  }, [lastAttempt, solved]);
}

export function TechQuestionsModule({
  publicState, onAction, lastAttempt, pending, disabled, moduleId = 'tech-questions', ...callbacks
}: ModuleViewProps & TechQuestionsCallbacks) {
  const state = readTechQuestionsView(publicState);
  const platform = useMemo(() => detectKeyPlatform(typeof navigator === 'undefined' ? undefined : navigator.userAgent), []);
  useAttemptCallbacks(lastAttempt, state?.solved === true, callbacks);

  if (!state) {
    return <p role="alert">Tech Questions state is not available.</p>;
  }
  return (
    <div data-module-id={moduleId}>
      <TechQuestions
        publicState={state}
        onSelect={onAction}
        platform={platform}
        feedback={lastAttempt ? { outcome: QUESTION_OUTCOMES[lastAttempt.outcome], at: lastAttempt.at } : undefined}
        pending={pending}
        disabled={disabled}
      />
    </div>
  );
}
