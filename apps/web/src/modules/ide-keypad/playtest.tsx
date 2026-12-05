import { useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ActionButton, THEME } from '@codeorxplode/ui';
import {
  createIdeKeypadRound, getIdeKeypadManual, IDE_KEYPAD_ID, type KeypadOutcome,
} from '../../../../../packages/game-engine/modules/ide-keypad/index.js';
import { SerialPlate } from '../../scene/SerialPlate.js';
import { IdeKeypad } from './IdeKeypad.js';

const SEED = new URLSearchParams(location.search).get('seed') ?? `ide-keypad-${Date.now()}`;
const GAME = createIdeKeypadRound(SEED, 'ide-keypad-playtest');
const MANUAL = getIdeKeypadManual('easy');

function Playtest() {
  const [round, setRound] = useState(GAME.initialRound);
  const [outcome, setOutcome] = useState<KeypadOutcome>();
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
          <div style={{ maxWidth: 260, margin: '0 auto 12px' }}>
            <SerialPlate serial={state.serial} />
          </div>
          <IdeKeypad publicState={state} outcome={outcome} disabled={round.status !== 'playing'}
            onAction={(payload) => {
              const { sessionId, revision } = round.snapshot;
              const result = GAME.press(round, {
                sessionId, revision, moduleId: IDE_KEYPAD_ID, actionId: `press-${nextActionId.current++}`, payload,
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
