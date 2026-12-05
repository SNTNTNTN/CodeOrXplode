import { describe, expect, it, vi } from 'vitest';
import { MUTE_STORAGE_KEY, SOUND_CUES, createGameSoundPlayer, readStoredMute, storeMute } from './game-sound.js';

function createFakeAudioContext() {
  const oscillators: { type: string; start: ReturnType<typeof vi.fn>; stop: ReturnType<typeof vi.fn> }[] = [];
  const param = { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() };
  class FakeAudioContext {
    state = 'running';
    currentTime = 0;
    destination = {};
    resume = vi.fn();
    createOscillator() {
      const gainNode = { gain: param, connect: (target: unknown) => target };
      const oscillator = { type: '', frequency: param, connect: () => gainNode, start: vi.fn(), stop: vi.fn() };
      oscillators.push(oscillator);
      return oscillator;
    }
    createGain() {
      return { gain: param, connect: (target: unknown) => target };
    }
  }
  return { FakeAudioContext: FakeAudioContext as unknown as new () => AudioContext, oscillators };
}

describe('createGameSoundPlayer', () => {
  it('plays one oscillator per tone of a cue', () => {
    const { FakeAudioContext, oscillators } = createFakeAudioContext();
    createGameSoundPlayer(FakeAudioContext).play('win');

    expect(oscillators).toHaveLength(SOUND_CUES.win.length);
    expect(oscillators.every((oscillator) => oscillator.start.mock.calls.length === 1)).toBe(true);
  });

  it('stays silent without Web Audio support', () => {
    expect(() => createGameSoundPlayer(null).play('strike')).not.toThrow();
  });

  it('disables itself when the audio context cannot be created', () => {
    const constructor = vi.fn(() => {
      throw new Error('blocked');
    });
    const player = createGameSoundPlayer(constructor as unknown as new () => AudioContext);
    player.play('hit');
    player.play('hit');

    expect(constructor).toHaveBeenCalledTimes(1);
  });
});

describe('mute preference', () => {
  it('round-trips through storage', () => {
    const values = new Map<string, string>();
    const storage = { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => void values.set(key, value) };

    expect(readStoredMute(storage)).toBe(false);
    storeMute(true, storage);
    expect(values.get(MUTE_STORAGE_KEY)).toBe('true');
    expect(readStoredMute(storage)).toBe(true);
  });

  it('treats unavailable storage as unmuted', () => {
    const throwing = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('denied'); } };

    expect(readStoredMute(throwing)).toBe(false);
    expect(() => storeMute(true, throwing)).not.toThrow();
    expect(readStoredMute(undefined)).toBe(false);
  });
});
