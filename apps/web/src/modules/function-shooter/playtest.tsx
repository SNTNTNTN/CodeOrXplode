import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ActionButton, THEME } from '@codeorxplode/ui';
import { createFunctionShooterRound, type ShotOutcome } from '../../../../../packages/game-engine/modules/function-shooter/round.js';
import { FUNCTION_SHOOTER_ID } from '../../../../../packages/game-engine/modules/function-shooter/rules.js';
import { FunctionShooter } from './index.js';

const SEED = new URLSearchParams(location.search).get('seed') ?? 'playtest';
const GAME = createFunctionShooterRound(SEED, 'function-shooter-playtest');

function Playtest() {
  const [round, setRound] = useState(GAME.initialRound);
  const [outcome, setOutcome] = useState<ShotOutcome>();
  const [shotCount, setShotCount] = useState(0);
  const state = GAME.getPublicState(round);

  return (
    <div style={{ margin: '16px auto', maxWidth: 720, color: THEME.text, fontFamily: 'system-ui' }}>
      {round.status === 'waiting' ? (
        <ActionButton onClick={() => setRound(GAME.start(Date.now(), {
          durationMs: 120_000, maxStrikes: 3, strikePenaltyMs: 0, mode: 'solo', difficulty: 'easy',
        }))}>Start playtest</ActionButton>
      ) : state && (
        <>
          <p>Strikes {round.strikes} / {round.settings.maxStrikes}</p>
          <FunctionShooter publicState={state} outcome={outcome} outcomeKey={shotCount} disabled={round.status !== 'playing'}
            onShot={(report) => console.info('shot', report)}
            onAction={(payload) => {
              const { sessionId, revision } = round.snapshot;
              const result = GAME.submitShot(round, {
                sessionId, revision, moduleId: FUNCTION_SHOOTER_ID, actionId: `shot-${revision}`, payload,
              }, Date.now());
              setRound(result.round);
              setOutcome(result.outcome);
              setShotCount((count) => count + 1);
            }} />
          {(round.status === 'solved' || round.status === 'failed') && (
            <p role="status">
              {round.status === 'solved' ? 'Completed' : 'Round ended'} in {((round.endedAt - round.startedAt) / 1000).toFixed(1)} s
            </p>
          )}
        </>
      )}
    </div>
  );
}

document.body.style.background = THEME.background;
createRoot(document.getElementById('root')!).render(<Playtest />);
