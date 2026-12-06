import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { detectFinishCue, detectRoundCue, detectTickCue, getGameRoundView, type RoundModel } from './game-round.js';
import { createGameSoundPlayer, readStoredMute, storeMute, type GameSoundPlayer } from './game-sound.js';

const SECOND_BOUNDARY_OFFSET_MS = 5;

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
    const cue = detectRoundCue(previousModel.current, model);
    previousModel.current = model;
    if (cue && !muted) {
      player.play(cue);
    }
  }, [model, muted, player]);

  const mutedRef = useRef(muted);
  mutedRef.current = muted;

  useEffect(() => {
    setNow(clock());
    const deadline = model.deadline;
    if (!playing || deadline === null) {
      return undefined;
    }
    let handle: ReturnType<typeof setTimeout> | undefined;
    const scheduleNextSecond = () => {
      const remainingMs = deadline - clock();
      if (remainingMs <= 0) {
        return;
      }
      handle = setTimeout(() => {
        const tickAt = clock();
        const leftMs = deadline - tickAt;
        setNow(tickAt);
        if (leftMs > 0 && !mutedRef.current) {
          player.play(detectTickCue(leftMs));
        }
        scheduleNextSecond();
      }, (remainingMs % 1000) + SECOND_BOUNDARY_OFFSET_MS);
    };
    scheduleNextSecond();
    return () => clearTimeout(handle);
  }, [playing, model.deadline, clock, player]);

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
