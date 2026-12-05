import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ActionButton, THEME } from '@codeorxplode/ui';
import { createProductPoolRound, getProductPoolManual } from '../../../../../packages/game-engine/modules/product-pool/index.js';
import { PRODUCT_POOL_ID } from '../../../../../packages/game-engine/modules/product-pool/table.js';
import { ProductPool } from './index.js';

const SEED = new URLSearchParams(location.search).get('seed') ?? 'pool-playtest';
const GAME = createProductPoolRound(SEED, 'product-pool-playtest');
const MANUAL = getProductPoolManual('easy');

function Playtest() {
  const [state, setState] = useState(GAME.initialRound);
  const nextActionId = useRef(0);
  const { round, activeShot, lastShot } = state;
  const playback = activeShot?.playback;
  const publicState = GAME.getPublicState(state);

  useEffect(() => {
    if (!playback) return;
    const endAt = playback.startedAt + playback.durationMs;
    const timer = window.setTimeout(() => {
      setState((current) => GAME.settleShot(current, Math.max(endAt, Date.now())));
    }, Math.max(0, endAt - Date.now()));
    return () => window.clearTimeout(timer);
  }, [playback]);

  return (
    <div style={{ margin: '16px auto', maxWidth: 720, color: THEME.text, fontFamily: 'system-ui' }}>
      {round.status === 'waiting' ? (
        <ActionButton onClick={() => setState(GAME.start(Date.now(), {
          durationMs: 120_000, maxStrikes: 3, strikePenaltyMs: 0, mode: 'solo', difficulty: 'easy',
        }))}>Start playtest</ActionButton>
      ) : (
        <>
          <p>Strikes {round.strikes} / {round.settings.maxStrikes}</p>
          <ProductPool publicState={publicState} playback={playback} lastShot={lastShot}
            disabled={round.status !== 'playing'} onAction={(payload) => {
              const { sessionId, revision } = round.snapshot;
              const now = Date.now();
              const actionId = `shot-${nextActionId.current++}`;
              setState((current) => GAME.submitShot(current, {
                sessionId, revision, moduleId: PRODUCT_POOL_ID, actionId, payload,
              }, now));
            }} />
          {round.status === 'failed' && <p role="status">Round ended</p>}
          <details style={{ marginTop: 12 }}>
            <summary>Product legend</summary>
            <ul>{MANUAL.visibleInformation.map((entry) => <li key={entry}>{entry}</li>)}</ul>
          </details>
        </>
      )}
    </div>
  );
}

document.body.style.background = THEME.background;
createRoot(document.getElementById('root')!).render(<Playtest />);
