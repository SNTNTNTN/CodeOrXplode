import { useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ActionButton, THEME } from '@codeorxplode/ui';
import {
  CODE_OUTPUT_ID, createCodeOutputRound, getCodeOutputManual, type CodeOutputOutcome,
} from '../../../../../packages/game-engine/modules/code-output/index.js';
import { CodeOutput } from './CodeOutput.js';

const SEED = new URLSearchParams(location.search).get('seed') ?? `code-output-${Date.now()}`;
const GAME = createCodeOutputRound(SEED, 'code-output-playtest');
const MANUAL = getCodeOutputManual('easy');

function Playtest() {
  const [round, setRound] = useState(GAME.initialRound);
  const [outcome, setOutcome] = useState<CodeOutputOutcome>();
  const nextActionId = useRef(0);
  const state = GAME.getPublicState(round);

  return (
    <div style={{ margin: '16px auto', maxWidth: 720, padding: '0 8px', color: THEME.text, fontFamily: 'system-ui' }}>
      {round.status === 'waiting' ? (
        <ActionButton onClick={() => setRound(GAME.start(Date.now(), {
          durationMs: 180_000, maxStrikes: 3, strikePenaltyMs: 0, mode: 'solo', difficulty: 'easy',
        }))}>Start playtest</ActionButton>
      ) : state && (
        <>
          <p>Strikes {round.strikes} / {round.settings.maxStrikes}</p>
          <CodeOutput publicState={state} outcome={outcome} disabled={round.status !== 'playing'}
            onAction={(payload) => {
              const { sessionId, revision } = round.snapshot;
              const result = GAME.submit(round, {
                sessionId, revision, moduleId: CODE_OUTPUT_ID, actionId: `word-${nextActionId.current++}`, payload,
              }, Date.now());
              setRound(result.round);
              setOutcome(result.outcome);
            }} />
          {(round.status === 'solved' || round.status === 'failed') && (
            <p role="status">
              {round.status === 'solved' ? 'Completed' : 'Round ended'} in {((round.endedAt - round.startedAt) / 1000).toFixed(1)} s
            </p>
          )}
          <details open style={{ marginTop: 12 }}>
            <summary>{MANUAL.title} manual</summary>
            <ul>{MANUAL.rules.map((rule) => <li key={rule}>{rule}</li>)}</ul>
            <ul>{MANUAL.visibleInformation.map((entry) => <li key={entry}>{entry}</li>)}</ul>
          </details>
        </>
      )}
    </div>
  );
}

document.body.style.background = THEME.background;
createRoot(document.getElementById('root')!).render(<Playtest />);
