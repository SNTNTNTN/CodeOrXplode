import { useEffect, useMemo, useState } from 'react';
import { readPoolState } from '../../../../../packages/game-engine/modules/product-pool/definition.js';
import type { ModuleViewProps } from '../registry.js';
import { replayPoolAttempt } from './pool-playback.js';
import { ProductPool } from './ProductPool.js';

export function ProductPoolModule({ publicState, onAction, lastAttempt, pending, disabled }: ModuleViewProps) {
  const state = readPoolState(publicState);
  const solved = state?.solved ?? false;
  const replay = useMemo(() => replayPoolAttempt(lastAttempt, solved), [lastAttempt, solved]);
  const endsAt = replay ? replay.playback.startedAt + replay.playback.durationMs : 0;
  const [playing, setPlaying] = useState(() => Date.now() < endsAt);

  useEffect(() => {
    const remainingMs = endsAt - Date.now();
    setPlaying(remainingMs > 0);
    if (remainingMs <= 0) return undefined;
    const timer = window.setTimeout(() => setPlaying(false), remainingMs);
    return () => window.clearTimeout(timer);
  }, [endsAt]);

  if (!state) {
    return <p role="alert">Product Pool state is not available.</p>;
  }
  return (
    <ProductPool
      publicState={state}
      playback={playing ? replay?.playback : undefined}
      lastShot={replay?.summary}
      disabled={disabled || pending}
      onAction={onAction}
    />
  );
}
