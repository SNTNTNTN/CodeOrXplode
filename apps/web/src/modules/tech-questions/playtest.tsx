import { useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ActionButton, THEME } from '@codeorxplode/ui';
import {
  createTechQuestionsRound, getTechQuestionsManual, TECH_QUESTIONS_ID,
} from '../../../../../packages/game-engine/modules/tech-questions/index.js';
import type { ModuleAttempt } from '../registry.js';
import { TechQuestionsModule } from './TechQuestionsModule.js';

const PARAMS = new URLSearchParams(location.search);
const SEED = PARAMS.get('seed') ?? `tech-questions-${Date.now()}`;
const GAME = createTechQuestionsRound(SEED, 'tech-questions-playtest');
const MANUAL = getTechQuestionsManual('easy');

function Playtest() {
  const [round, setRound] = useState(GAME.initialRound);
  const [lastAttempt, setLastAttempt] = useState<ModuleAttempt>();
  const [log, setLog] = useState<readonly string[]>([]);
  const nextActionId = useRef(0);
  const publicState = round.snapshot.modules[0]?.publicState ?? null;
  const append = (entry: string) => setLog((previous) => [entry, ...previous].slice(0, 8));

  return (
    <div style={{ margin: '16px auto', maxWidth: 720, padding: '0 8px', color: THEME.text, fontFamily: 'system-ui' }}>
      {round.status === 'waiting' ? (
        <ActionButton onClick={() => setRound(GAME.start(Date.now(), {
          durationMs: 120_000, maxStrikes: 3, strikePenaltyMs: 0, mode: 'solo', difficulty: 'easy',
        }))}>Start playtest</ActionButton>
      ) : (
        <>
          <p>Strikes {round.strikes} / {round.settings.maxStrikes}</p>
          <TechQuestionsModule
            moduleId={TECH_QUESTIONS_ID}
            publicState={publicState}
            lastAttempt={lastAttempt}
            disabled={round.status !== 'playing'}
            onAnswer={({ questionId, optionId, correct }) => append(`onAnswer ${questionId} ${optionId} ${correct}`)}
            onStrike={() => append('onStrike')}
            onSolved={() => append('onSolved')}
            onAction={(payload) => {
              const { sessionId, revision } = round.snapshot;
              const at = Date.now();
              const result = GAME.submit(round, {
                sessionId, revision, moduleId: TECH_QUESTIONS_ID, actionId: `answer-${nextActionId.current++}`, payload,
              }, at);
              setRound(result.round);
              setLastAttempt({
                outcome: result.outcome === 'correct' ? 'hit' : result.outcome === 'strike' ? 'miss' : 'rejected',
                payload, previousState: publicState, at,
              });
            }}
          />
          {(round.status === 'solved' || round.status === 'failed') && (
            <p role="status">
              {round.status === 'solved' ? 'Completed' : 'Round ended'} in {((round.endedAt - round.startedAt) / 1000).toFixed(1)} s
            </p>
          )}
          <ul aria-label="Callback log" style={{ fontFamily: THEME.fontMono, fontSize: 12, color: THEME.textMuted }}>
            {log.map((entry, index) => <li key={`${index}-${entry}`}>{entry}</li>)}
          </ul>
          <details style={{ marginTop: 12 }}>
            <summary>{MANUAL.title} manual</summary>
            <ul>{MANUAL.rules.map((rule) => <li key={rule}>{rule}</li>)}</ul>
          </details>
        </>
      )}
    </div>
  );
}

document.body.style.background = THEME.background;
createRoot(document.getElementById('root')!).render(<Playtest />);
