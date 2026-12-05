export type GameSoundCue = 'hit' | 'strike' | 'solved' | 'win' | 'loss';

interface Tone {
  readonly frequencyHz: number;
  readonly durationMs: number;
  readonly delayMs: number;
  readonly wave: OscillatorType;
}

export const SOUND_CUES: Readonly<Record<GameSoundCue, readonly Tone[]>> = {
  hit: [{ frequencyHz: 660, durationMs: 80, delayMs: 0, wave: 'square' }],
  strike: [
    { frequencyHz: 180, durationMs: 160, delayMs: 0, wave: 'sawtooth' },
    { frequencyHz: 120, durationMs: 220, delayMs: 140, wave: 'sawtooth' },
  ],
  solved: [
    { frequencyHz: 523, durationMs: 90, delayMs: 0, wave: 'triangle' },
    { frequencyHz: 784, durationMs: 140, delayMs: 90, wave: 'triangle' },
  ],
  win: [
    { frequencyHz: 523, durationMs: 120, delayMs: 0, wave: 'triangle' },
    { frequencyHz: 659, durationMs: 120, delayMs: 120, wave: 'triangle' },
    { frequencyHz: 1047, durationMs: 260, delayMs: 240, wave: 'triangle' },
  ],
  loss: [
    { frequencyHz: 220, durationMs: 300, delayMs: 0, wave: 'sawtooth' },
    { frequencyHz: 82, durationMs: 600, delayMs: 260, wave: 'sawtooth' },
  ],
};

export const MUTE_STORAGE_KEY = 'codeorxplode:muted';

const PEAK_GAIN = 0.08;

export interface GameSoundPlayer {
  play(cue: GameSoundCue): void;
}

type AudioContextConstructor = new () => AudioContext;

function getAudioContextConstructor(): AudioContextConstructor | null {
  if (typeof window === 'undefined') {
    return null;
  }
  const scope = window as Window & { AudioContext?: AudioContextConstructor; webkitAudioContext?: AudioContextConstructor };
  return scope.AudioContext ?? scope.webkitAudioContext ?? null;
}

export function createGameSoundPlayer(createContext = getAudioContextConstructor()): GameSoundPlayer {
  let context: AudioContext | null = null;

  return {
    play(cue) {
      if (!createContext) {
        return;
      }
      try {
        context ??= new createContext();
        if (context.state === 'suspended') {
          void context.resume();
        }
        for (const tone of SOUND_CUES[cue]) {
          const startAt = context.currentTime + tone.delayMs / 1000;
          const stopAt = startAt + tone.durationMs / 1000;
          const oscillator = context.createOscillator();
          const gain = context.createGain();
          oscillator.type = tone.wave;
          oscillator.frequency.setValueAtTime(tone.frequencyHz, startAt);
          gain.gain.setValueAtTime(PEAK_GAIN, startAt);
          gain.gain.exponentialRampToValueAtTime(0.0001, stopAt);
          oscillator.connect(gain).connect(context.destination);
          oscillator.start(startAt);
          oscillator.stop(stopAt);
        }
      } catch {
        createContext = null;
      }
    },
  };
}

export function readStoredMute(storage: Pick<Storage, 'getItem'> | undefined = getLocalStorage()): boolean {
  try {
    return storage?.getItem(MUTE_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function storeMute(muted: boolean, storage: Pick<Storage, 'setItem'> | undefined = getLocalStorage()): void {
  try {
    storage?.setItem(MUTE_STORAGE_KEY, String(muted));
  } catch {
    return;
  }
}

function getLocalStorage(): Storage | undefined {
  try {
    return typeof window === 'undefined' ? undefined : window.localStorage;
  } catch {
    return undefined;
  }
}
