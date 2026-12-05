import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  createGameRound,
  detectRoundCue,
  getGameRoundView,
  getPublicModuleStates,
  startGameRound,
  submitModuleAction,
  tickGameRound,
  type CreateGameRoundInput,
  type GameRound,
} from './game-round.js';
import { createGameSoundPlayer, readStoredMute, storeMute, type GameSoundPlayer } from './game-sound.js';

export const ROUND_TICK_MS = 250;

export interface UseGameRoundOptions extends CreateGameRoundInput {
  readonly clock?: () => number;
  readonly soundPlayer?: GameSoundPlayer;
}

export function useGameRound({ sessionId, seed, moduleIds, engine, clock = Date.now, soundPlayer }: UseGameRoundOptions) {
  const [round, setRound] = useState<GameRound>(() => startGameRound(createGameRound({ sessionId, seed, moduleIds, engine }), clock()));
  const [now, setNow] = useState(() => clock());
  const [muted, setMuted] = useState(readStoredMute);
  const [player] = useState(() => soundPlayer ?? createGameSoundPlayer());
  const previousRound = useRef(round);
  const playing = round.state.status === 'playing';

  useEffect(() => {
    if (!playing) {
      return undefined;
    }
    const interval = setInterval(() => {
      const tickAt = clock();
      setNow(tickAt);
      setRound((current) => tickGameRound(current, tickAt));
    }, ROUND_TICK_MS);
    return () => clearInterval(interval);
  }, [playing, clock]);

  useEffect(() => {
    const cue = detectRoundCue(previousRound.current, round);
    previousRound.current = round;
    if (cue && !muted) {
      player.play(cue);
    }
  }, [round, muted, player]);

  const sendAction = useCallback((moduleId: string, payload: unknown) => {
    const actionAt = clock();
    setNow(actionAt);
    setRound((current) => submitModuleAction(current, { moduleId, payload, now: actionAt }));
  }, [clock]);

  const toggleMuted = useCallback(() => {
    setMuted((current) => {
      storeMute(!current);
      return !current;
    });
  }, []);

  const view = useMemo(() => getGameRoundView(round, now), [round, now]);
  const publicStates = useMemo(() => getPublicModuleStates(round), [round]);

  return { round, view, publicStates, placements: round.placements, sendAction, muted, toggleMuted };
}
