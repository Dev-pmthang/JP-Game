import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSilentAudioPlayer } from '../../src/application/ports/AudioPlayer';
import { SOUND_CUES } from '../../src/core/audio/cues';
import { ELEMENTS } from '../../src/core/schemas/character';
import { createWebAudioPlayer } from '../../src/infrastructure/audio/webAudioPlayer';

/** Just enough of Web Audio to see what the player asks of it. */
function fakeContext() {
  const log = { oscillators: [] as { start: number; stop: number }[], noises: [] as { start: number }[], gains: [] as { targets: number[]; disconnected: boolean }[] };
  const param = (targets?: number[]) => ({
    value: 0,
    setValueAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
    setTargetAtTime: vi.fn((value: number) => void targets?.push(value)),
  });
  const node = <N extends object>(extra: N) => {
    const self = { connect: (next: unknown) => next, disconnect: vi.fn(), ...extra };
    return self;
  };
  const context = {
    currentTime: 10,
    sampleRate: 100,
    state: 'suspended' as 'suspended' | 'running' | 'closed',
    destination: node({}),
    resume: vi.fn(async () => void (context.state = 'running')),
    suspend: vi.fn(async () => void (context.state = 'suspended')),
    close: vi.fn(async () => void (context.state = 'closed')),
    createOscillator: () => {
      const entry = { start: 0, stop: 0 };
      log.oscillators.push(entry);
      return node({ type: 'sine', frequency: param(), start: (at: number) => void (entry.start = at), stop: (at: number) => void (entry.stop = at) });
    },
    createGain: () => {
      const entry = { targets: [] as number[], disconnected: false };
      log.gains.push(entry);
      return { gain: param(entry.targets), connect: (next: unknown) => next, disconnect: () => void (entry.disconnected = true) };
    },
    createBiquadFilter: () => node({ type: 'lowpass', frequency: param(), Q: param() }),
    createDynamicsCompressor: () => node({}),
    createBuffer: (_channels: number, length: number) => ({ getChannelData: () => new Float32Array(length) }),
    createBufferSource: () => {
      const entry = { start: 0 };
      log.noises.push(entry);
      return node({ buffer: null, loop: false, start: (at: number) => void (entry.start = at), stop: vi.fn() });
    },
  };
  return { context, log, factory: () => context as unknown as AudioContext };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('the Web Audio player', () => {
  it('makes no sound, and opens nothing, before the player has pressed something', () => {
    const fake = fakeContext();
    const factory = vi.fn(fake.factory);
    const player = createWebAudioPlayer(factory);
    player.setLevels({ music: 1, effects: 1 });
    player.music('menu');
    player.play('hit');
    expect(factory).not.toHaveBeenCalled();
    expect(fake.log.oscillators).toHaveLength(0);
  });

  it('starts the music that was asked for once it is unlocked, and wakes the browser\'s audio', () => {
    const fake = fakeContext();
    const player = createWebAudioPlayer(fake.factory);
    player.setLevels({ music: 0.5, effects: 0.8 });
    player.music('menu');
    player.unlock();
    expect(fake.context.resume).toHaveBeenCalledTimes(1);
    const first = fake.log.oscillators.length;
    expect(first).toBeGreaterThan(0);
    // Every note is handed over for a time that is still to come.
    for (const note of fake.log.oscillators) expect(note.start).toBeGreaterThanOrEqual(10);
    // And more follow as time passes.
    fake.context.currentTime = 11;
    vi.advanceTimersByTime(200);
    expect(fake.log.oscillators.length).toBeGreaterThan(first);
  });

  it('plays every effect in every colour, at the moment asked for', () => {
    const fake = fakeContext();
    const player = createWebAudioPlayer(fake.factory);
    player.setLevels({ music: 0, effects: 1 });
    player.unlock();
    for (const cue of SOUND_CUES) {
      for (const colour of ELEMENTS) {
        const before = fake.log.oscillators.length + fake.log.noises.length;
        player.play(cue, { colour, delayMs: 500, lengthMs: 1200 });
        const made = [...fake.log.oscillators, ...fake.log.noises].slice(before);
        expect(fake.log.oscillators.length + fake.log.noises.length, cue + ' ' + colour).toBeGreaterThan(before);
        expect(Math.min(...[...fake.log.oscillators.slice(-1), ...made].map((sound) => sound.start)), cue).toBeGreaterThanOrEqual(10.5);
      }
    }
  });

  it('plays no effect while effects are silent, and no music while music is silent', () => {
    const fake = fakeContext();
    const player = createWebAudioPlayer(fake.factory);
    player.setLevels({ music: 0, effects: 0 });
    player.music('battle');
    player.unlock();
    player.play('ultimateHit');
    vi.advanceTimersByTime(500);
    expect(fake.log.oscillators).toHaveLength(0);
    expect(fake.log.noises).toHaveLength(0);

    // Turning the music up starts it without another press.
    player.setLevels({ music: 0.4, effects: 0 });
    expect(fake.log.oscillators.length).toBeGreaterThan(0);
  });

  it('keeps loudness between silence and full, whatever it is given', () => {
    const fake = fakeContext();
    const player = createWebAudioPlayer(fake.factory);
    player.unlock();
    player.setLevels({ music: 7, effects: Number.NaN });
    player.play('hit');
    expect(fake.log.oscillators).toHaveLength(0);
    const [effects, music] = fake.log.gains;
    expect(effects?.targets.at(-1)).toBe(0);
    expect(music?.targets.at(-1)).toBeGreaterThan(0);
    expect(music?.targets.at(-1)).toBeLessThanOrEqual(1);
  });

  it('changes tune without starting the same one again', () => {
    const fake = fakeContext();
    const player = createWebAudioPlayer(fake.factory);
    player.setLevels({ music: 1, effects: 1 });
    player.music('menu');
    player.unlock();
    const before = fake.log.gains.length;
    player.music('menu');
    expect(fake.log.gains.length).toBe(before);
    expect(fake.log.gains.some((gain) => gain.targets.at(-1) === 0)).toBe(false);
    player.music('battle');
    // The battle tune gets its own bus; the menu's is faded out, then let go.
    expect(fake.log.gains.length).toBeGreaterThan(before);
    const old = fake.log.gains.filter((gain) => gain.targets.at(-1) === 0);
    expect(old).toHaveLength(1);
    expect(old[0]?.disconnected).toBe(false);
    vi.advanceTimersByTime(1000);
    expect(old[0]?.disconnected).toBe(true);
  });

  it('falls silent while the page is hidden and picks the music up again afterwards', () => {
    const fake = fakeContext();
    const player = createWebAudioPlayer(fake.factory);
    player.setLevels({ music: 1, effects: 1 });
    player.music('battle');
    player.unlock();
    player.suspend();
    expect(fake.context.suspend).toHaveBeenCalledTimes(1);
    const quiet = fake.log.oscillators.length;
    player.play('hit');
    vi.advanceTimersByTime(500);
    expect(fake.log.oscillators.length).toBe(quiet);
    player.resume();
    expect(fake.context.state).toBe('running');
    expect(fake.log.oscillators.length).toBeGreaterThan(quiet);
  });

  it('stays silent, without an error, in a browser that has no Web Audio or refuses it', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    for (const factory of [() => null, () => { throw new Error('not allowed'); }]) {
      const made = vi.fn(factory);
      const player = createWebAudioPlayer(made);
      player.setLevels({ music: 1, effects: 1 });
      player.music('menu');
      player.unlock();
      player.unlock();
      player.play('hit');
      player.suspend();
      player.resume();
      player.dispose();
      // It does not keep asking.
      expect(made).toHaveBeenCalledTimes(1);
    }
  });

  it('closes the browser\'s audio when it is disposed of, and does nothing afterwards', () => {
    const fake = fakeContext();
    const player = createWebAudioPlayer(fake.factory);
    player.setLevels({ music: 1, effects: 1 });
    player.music('menu');
    player.unlock();
    player.dispose();
    expect(fake.context.close).toHaveBeenCalledTimes(1);
    const after = fake.log.oscillators.length;
    player.unlock();
    player.play('hit');
    vi.advanceTimersByTime(500);
    expect(fake.log.oscillators.length).toBe(after);
  });
});

describe('the silent player', () => {
  it('accepts every call and does nothing', () => {
    const player = createSilentAudioPlayer();
    player.unlock();
    player.setLevels({ music: 1, effects: 1 });
    player.music('battle');
    player.play('hit', { delayMs: 10 });
    player.suspend();
    player.resume();
    expect(() => player.dispose()).not.toThrow();
  });
});
