import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { GameScreen, PLAYABLE_MODULE_IDS, SEED_PARAM, resolveRoundSeed } from '../game/index.js';

export function GamePage() {
  const [searchParams] = useSearchParams();
  const [seed] = useState(() => resolveRoundSeed(searchParams.get(SEED_PARAM)));
  return <GameScreen key={seed} sessionId={`local-${seed}`} seed={seed} moduleIds={PLAYABLE_MODULE_IDS} />;
}
