import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ActionButton, THEME } from '@codeorxplode/ui';
import {
  createHoldButtonRound, getHoldButtonManual, HOLD_BUTTON_ID, type HoldOutcome,
} from '../../../../../packages/game-engine/modules/hold-button/index.js';
import { HoldButton } from './HoldButton.js';

const SEED = new URLSearchParams(location.search).get('seed') ?? `hold-button-${Date.now()}`;
const GAME = createHoldButtonRound(SEED, 'hold-button-playtest');
const MANUAL = getHoldButtonManual('easy');
const TICK_MS = 250;

function Playtest() {
  const [round, setRound] = useState(GAME.initialRound);
  const [outcome, setOutcome] = useState<HoldOutcome>();
  const [now, setNow] = useState(() => Date.now());
  const nextActionId = useRef(0);
  const state = GAME.getPublicState(round);

  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => clearInterval(interval);
  }, []);

  return (
    <div style={{ margin: '16px auto', maxWidth: 720, padding: '0 8px', color: THEME.text, fontFamily: 'system-ui' }}>
      {round.status === 'waiting' ? (
        <ActionButton onClick={() => setRound(GAME.start(Date.now(), {
          durationMs: 180_000, maxStrikes: 3, strikePenaltyMs: 0, mode: 'solo', difficulty: 'easy',
        }))}>Start playtest</ActionButton>
      ) : state && (
        <>
          <p>Strikes {round.strikes} / {round.settings.maxStrikes}</p>
          <HoldButton
            publicState={state}
            remainingMs={round.status === 'playing' ? Math.max(0, round.deadline - now) : Math.max(0, round.deadline - round.endedAt)}
            outcome={outcome}
            disabled={round.status !== 'playing'}
            onAction={(payload) => {
              const { sessionId, revision } = round.snapshot;
              const result = GAME.release(round, {
                sessionId, revision, moduleId: HOLD_BUTTON_ID, actionId: `release-${nextActionId.current++}`, payload,
              }, Date.now());
              setRound(result.round);
              setOutcome(result.outcome);
            }}
          />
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
