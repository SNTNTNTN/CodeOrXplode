import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { detectFinishCue, detectRoundCue, getGameRoundView, type RoundModel } from './game-round.js';
import { createGameSoundPlayer, readStoredMute, storeMute, type GameSoundPlayer } from './game-sound.js';

export const ROUND_TICK_MS = 250;

export interface UseGameRoundOptions {
  readonly clock?: () => number;
  readonly soundPlayer?: GameSoundPlayer;
}

export function useGameRound(model: RoundModel, { clock = Date.now, soundPlayer }: UseGameRoundOptions = {}) {
  const [now, setNow] = useState(() => clock());
  const [muted, setMuted] = useState(readStoredMute);
  const [player] = useState(() => soundPlayer ?? createGameSoundPlayer());
  const previousModel = useRef(model);
  const playing = model.status === 'playing';

  useEffect(() => {
    setNow(clock());
    if (!playing) {
      return undefined;
    }
    const interval = setInterval(() => setNow(clock()), ROUND_TICK_MS);
    return () => clearInterval(interval);
  }, [playing, clock]);

  useEffect(() => {
    const cue = detectRoundCue(previousModel.current, model);
    previousModel.current = model;
    if (cue && !muted) {
      player.play(cue);
    }
  }, [model, muted, player]);

  const toggleMuted = useCallback(() => {
    setMuted((current) => {
      storeMute(!current);
      return !current;
    });
  }, []);

  const view = useMemo(() => getGameRoundView(model, now), [model, now]);
  const previousStatus = useRef(view.status);

  useEffect(() => {
    const cue = detectFinishCue(previousStatus.current, view.status);
    previousStatus.current = view.status;
    if (cue && !muted) {
      player.play(cue);
    }
  }, [view.status, muted, player]);

  return { view, muted, toggleMuted };
}
