import { useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ActionButton, THEME } from '@codeorxplode/ui';
import {
  createIdeInspectionRound, getIdeInspectionManual, IDE_INSPECTION_ID, type ChoiceOutcome,
} from '../../../../../packages/game-engine/modules/ide-inspection/index.js';
import { IdeInspection } from './index.js';

const SEED = new URLSearchParams(location.search).get('seed') ?? 'inspection-playtest';
const GAME = createIdeInspectionRound(SEED, 'ide-inspection-playtest');
const MANUAL = getIdeInspectionManual('easy');

function Playtest() {
  const [round, setRound] = useState(GAME.initialRound);
  const [outcome, setOutcome] = useState<ChoiceOutcome>();
  const nextActionId = useRef(0);
  const state = GAME.getPublicState(round);

  return (
    <div style={{ margin: '16px auto', maxWidth: 720, padding: '0 8px', color: THEME.text, fontFamily: 'system-ui' }}>
      {round.status === 'waiting' ? (
        <ActionButton onClick={() => setRound(GAME.start(Date.now(), {
          durationMs: 120_000, maxStrikes: 3, strikePenaltyMs: 0, mode: 'solo', difficulty: 'easy',
        }))}>Start playtest</ActionButton>
      ) : state && (
        <>
          <p>Strikes {round.strikes} / {round.settings.maxStrikes}</p>
          <IdeInspection publicState={state} outcome={outcome} disabled={round.status !== 'playing'}
            onAction={(payload) => {
              const { sessionId, revision } = round.snapshot;
              const result = GAME.choose(round, {
                sessionId, revision, moduleId: IDE_INSPECTION_ID, actionId: `choice-${nextActionId.current++}`, payload,
              }, Date.now());
              setRound(result.round);
              setOutcome(result.outcome);
            }} />
          {(round.status === 'solved' || round.status === 'failed') && (
            <p role="status">
              {round.status === 'solved' ? 'Completed' : 'Round ended'} in {((round.endedAt - round.startedAt) / 1000).toFixed(1)} s
            </p>
          )}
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
