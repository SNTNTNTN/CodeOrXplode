export type GameSoundCue = 'hit' | 'strike' | 'solved' | 'defused' | 'exploded' | 'tick' | 'tock' | 'urgentTick' | 'shoot';

interface Tone {
  readonly frequencyHz: number;
  readonly durationMs: number;
  readonly delayMs: number;
  readonly wave: OscillatorType;
}

type SoundRenderer = (context: AudioContext, startAt: number) => void;

const PEAK_GAIN = 0.08;
const EXPLOSION_GAIN = 0.5;
const SILENT_GAIN = 0.0001;

export const TONE_CUES: Readonly<Record<'hit' | 'strike' | 'solved', readonly Tone[]>> = {
  hit: [{ frequencyHz: 660, durationMs: 80, delayMs: 0, wave: 'square' }],
  strike: [
    { frequencyHz: 180, durationMs: 160, delayMs: 0, wave: 'sawtooth' },
    { frequencyHz: 120, durationMs: 220, delayMs: 140, wave: 'sawtooth' },
  ],
  solved: [
    { frequencyHz: 523, durationMs: 90, delayMs: 0, wave: 'triangle' },
    { frequencyHz: 784, durationMs: 140, delayMs: 90, wave: 'triangle' },
  ],
};

const DEFUSED_CHIME: readonly Tone[] = [
  { frequencyHz: 659, durationMs: 160, delayMs: 450, wave: 'triangle' },
  { frequencyHz: 880, durationMs: 160, delayMs: 570, wave: 'triangle' },
  { frequencyHz: 1319, durationMs: 600, delayMs: 690, wave: 'triangle' },
];

function playTones(context: AudioContext, startAt: number, tones: readonly Tone[]): void {
  for (const tone of tones) {
    const toneStart = startAt + tone.delayMs / 1000;
    const toneStop = toneStart + tone.durationMs / 1000;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = tone.wave;
    oscillator.frequency.setValueAtTime(tone.frequencyHz, toneStart);
    gain.gain.setValueAtTime(PEAK_GAIN, toneStart);
    gain.gain.exponentialRampToValueAtTime(SILENT_GAIN, toneStop);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(toneStart);
    oscillator.stop(toneStop);
  }
}

function createNoiseSource(context: AudioContext, durationS: number): AudioBufferSourceNode {
  const buffer = context.createBuffer(1, Math.ceil(context.sampleRate * durationS), context.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let index = 0; index < samples.length; index += 1) {
    samples[index] = Math.random() * 2 - 1;
  }
  const source = context.createBufferSource();
  source.buffer = buffer;
  return source;
}

function playExplosion(context: AudioContext, startAt: number): void {
  const blastDurationS = 2.2;
  const noise = createNoiseSource(context, blastDurationS);
  const filter = context.createBiquadFilter();
  const blastGain = context.createGain();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(4000, startAt);
  filter.frequency.exponentialRampToValueAtTime(60, startAt + blastDurationS);
  blastGain.gain.setValueAtTime(SILENT_GAIN, startAt);
  blastGain.gain.exponentialRampToValueAtTime(EXPLOSION_GAIN, startAt + 0.01);
  blastGain.gain.exponentialRampToValueAtTime(SILENT_GAIN, startAt + blastDurationS);
  noise.connect(filter).connect(blastGain).connect(context.destination);
  noise.start(startAt);
  noise.stop(startAt + blastDurationS);

  const thumpDurationS = 1;
  const thump = context.createOscillator();
  const thumpGain = context.createGain();
  thump.type = 'sine';
  thump.frequency.setValueAtTime(120, startAt);
  thump.frequency.exponentialRampToValueAtTime(30, startAt + 0.6);
  thumpGain.gain.setValueAtTime(EXPLOSION_GAIN, startAt);
  thumpGain.gain.exponentialRampToValueAtTime(SILENT_GAIN, startAt + thumpDurationS);
  thump.connect(thumpGain).connect(context.destination);
  thump.start(startAt);
  thump.stop(startAt + thumpDurationS);
}

interface Click {
  readonly frequencyHz: number;
  readonly gain: number;
}

const CLICKS: Readonly<Record<'tick' | 'tock' | 'urgentTick', Click>> = {
  tick: { frequencyHz: 3200, gain: 0.3 },
  tock: { frequencyHz: 2400, gain: 0.3 },
  urgentTick: { frequencyHz: 4200, gain: 0.6 },
};

function playClick(context: AudioContext, startAt: number, click: Click): void {
  const durationS = 0.03;
  const noise = createNoiseSource(context, durationS);
  const filter = context.createBiquadFilter();
  const gain = context.createGain();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(click.frequencyHz, startAt);
  filter.Q.setValueAtTime(8, startAt);
  gain.gain.setValueAtTime(click.gain, startAt);
  gain.gain.exponentialRampToValueAtTime(SILENT_GAIN, startAt + durationS);
  noise.connect(filter).connect(gain).connect(context.destination);
  noise.start(startAt);
  noise.stop(startAt + durationS);
}

function playShoot(context: AudioContext, startAt: number): void {
  const zapDurationS = 0.18;
  const zap = context.createOscillator();
  const zapGain = context.createGain();
  zap.type = 'square';
  zap.frequency.setValueAtTime(1400, startAt);
  zap.frequency.exponentialRampToValueAtTime(180, startAt + zapDurationS);
  zapGain.gain.setValueAtTime(PEAK_GAIN, startAt);
  zapGain.gain.exponentialRampToValueAtTime(SILENT_GAIN, startAt + zapDurationS);
  zap.connect(zapGain).connect(context.destination);
  zap.start(startAt);
  zap.stop(startAt + zapDurationS);

  const burstDurationS = 0.06;
  const burst = createNoiseSource(context, burstDurationS);
  const burstFilter = context.createBiquadFilter();
  const burstGain = context.createGain();
  burstFilter.type = 'highpass';
  burstFilter.frequency.setValueAtTime(1500, startAt);
  burstGain.gain.setValueAtTime(0.2, startAt);
  burstGain.gain.exponentialRampToValueAtTime(SILENT_GAIN, startAt + burstDurationS);
  burst.connect(burstFilter).connect(burstGain).connect(context.destination);
  burst.start(startAt);
  burst.stop(startAt + burstDurationS);
}

function playDefused(context: AudioContext, startAt: number): void {
  const snipDurationS = 0.04;
  const snip = createNoiseSource(context, snipDurationS);
  const snipFilter = context.createBiquadFilter();
  const snipGain = context.createGain();
  snipFilter.type = 'highpass';
  snipFilter.frequency.setValueAtTime(2500, startAt);
  snipGain.gain.setValueAtTime(0.25, startAt);
  snipGain.gain.exponentialRampToValueAtTime(SILENT_GAIN, startAt + snipDurationS);
  snip.connect(snipFilter).connect(snipGain).connect(context.destination);
  snip.start(startAt);
  snip.stop(startAt + snipDurationS);

  const powerDownStart = startAt + 0.06;
  const powerDownStop = powerDownStart + 0.35;
  const powerDown = context.createOscillator();
  const powerDownGain = context.createGain();
  powerDown.type = 'sine';
  powerDown.frequency.setValueAtTime(880, powerDownStart);
  powerDown.frequency.exponentialRampToValueAtTime(220, powerDownStop);
  powerDownGain.gain.setValueAtTime(PEAK_GAIN, powerDownStart);
  powerDownGain.gain.exponentialRampToValueAtTime(SILENT_GAIN, powerDownStop);
  powerDown.connect(powerDownGain).connect(context.destination);
  powerDown.start(powerDownStart);
  powerDown.stop(powerDownStop);

  playTones(context, startAt, DEFUSED_CHIME);
}

const SOUND_RENDERERS: Readonly<Record<GameSoundCue, SoundRenderer>> = {
  hit: (context, startAt) => playTones(context, startAt, TONE_CUES.hit),
  strike: (context, startAt) => playTones(context, startAt, TONE_CUES.strike),
  solved: (context, startAt) => playTones(context, startAt, TONE_CUES.solved),
  defused: playDefused,
  exploded: playExplosion,
  tick: (context, startAt) => playClick(context, startAt, CLICKS.tick),
  tock: (context, startAt) => playClick(context, startAt, CLICKS.tock),
  urgentTick: (context, startAt) => playClick(context, startAt, CLICKS.urgentTick),
  shoot: playShoot,
};

export const MUTE_STORAGE_KEY = 'codeorxplode:muted';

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
        SOUND_RENDERERS[cue](context, context.currentTime);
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
