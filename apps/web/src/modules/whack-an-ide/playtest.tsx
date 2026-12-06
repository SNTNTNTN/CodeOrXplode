import { useCallback, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ActionButton, THEME } from '@codeorxplode/ui';
import {
  createWhackAnIdeRound, getWhackAnIdeManual, WHACK_AN_IDE_ID, type WhackOutcome, type WhackPayload,
} from '../../../../../packages/game-engine/modules/whack-an-ide/index.js';
import type { RoundState } from '../../../../../packages/game-engine/src/index.js';
import { ProductSticker } from './ProductLogo.js';
import { WhackAnIde } from './WhackAnIde.js';

const SEED = new URLSearchParams(location.search).get('seed') ?? `whack-an-ide-${Date.now()}`;
const GAME = createWhackAnIdeRound(SEED, 'whack-an-ide-playtest');
const MANUAL = getWhackAnIdeManual('easy');

function Playtest() {
  const [round, setRound] = useState<RoundState>(GAME.initialRound);
  const [outcome, setOutcome] = useState<WhackOutcome>();
  const roundRef = useRef(round);
  const nextActionId = useRef(0);
  const state = GAME.getPublicState(round);

  const handleAction = useCallback((payload: WhackPayload) => {
    const current = roundRef.current;
    const { sessionId, revision } = current.snapshot;
    const result = GAME.act(current, {
      sessionId, revision, moduleId: WHACK_AN_IDE_ID, actionId: `whack-${nextActionId.current++}`, payload,
    }, Date.now());
    roundRef.current = result.round;
    setRound(result.round);
    setOutcome(result.outcome);
  }, []);

  return (
    <div style={{ margin: '16px auto', maxWidth: 720, padding: '0 8px', color: THEME.text, fontFamily: 'system-ui' }}>
      {round.status === 'waiting' ? (
        <ActionButton onClick={() => {
          const started = GAME.start(Date.now(), { durationMs: 180_000, maxStrikes: 3, strikePenaltyMs: 0, mode: 'solo', difficulty: 'easy' });
          roundRef.current = started;
          setRound(started);
        }}>Start playtest</ActionButton>
      ) : state && (
        <>
          <p>Strikes {round.strikes} / {round.settings.maxStrikes}</p>
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 12 }}>
            <ProductSticker product={state.target} />
          </div>
          <WhackAnIde publicState={state} outcome={outcome} disabled={round.status !== 'playing'} onAction={handleAction} />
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
