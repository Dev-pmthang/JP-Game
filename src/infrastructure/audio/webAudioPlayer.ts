import type { AudioPlayer, SoundLevels, SoundOptions } from '../../application/ports/AudioPlayer';
import type { SoundColour, SoundCue } from '../../core/audio/cues';
import { hertz, stepSeconds, TRACKS, type MusicTrackName } from '../../core/audio/tracks';

type Wave = OscillatorType;

/** How far ahead notes are handed to the browser, and how often. Long enough to survive a busy frame. */
const AHEAD_SECONDS = 0.35;
const TICK_MS = 90;
/** Music is quieter than the effects at the same setting, so a blow is always heard over it. */
const MUSIC_TRIM = 0.42;

export type AudioContextFactory = () => AudioContext | null;

const browserFactory: AudioContextFactory = () => {
  const Context = window.AudioContext ?? (window as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  return Context ? new Context() : null;
};

/**
 * The game's sound, made in the browser with Web Audio: no recordings are
 * downloaded. Music is played from the notes in `core/audio/tracks`; each
 * sound effect is a few oscillators and bursts of noise.
 */
export function createWebAudioPlayer(makeContext: AudioContextFactory = browserFactory): AudioPlayer {
  let context: AudioContext | null = null;
  let failed = false;
  let effectsBus: GainNode | null = null;
  let musicBus: GainNode | null = null;
  let trackBus: GainNode | null = null;
  let noise: AudioBuffer | null = null;
  let levels: SoundLevels = { music: 0, effects: 0 };
  let wanted: MusicTrackName | null = null;
  let playing: MusicTrackName | null = null;
  let timer: ReturnType<typeof setInterval> | null = null;
  let step = 0;
  let nextTime = 0;
  let asleep = false;

  // ── Building blocks ────────────────────────────────────────────────────────

  /** A note that fades away: `from`→`to` hertz over its length. */
  function tone(out: AudioNode, wave: Wave, from: number, to: number, at: number, length: number, loudness: number, attack = 0.005): void {
    if (!context) return;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = wave;
    oscillator.frequency.setValueAtTime(from, at);
    if (to !== from) oscillator.frequency.exponentialRampToValueAtTime(Math.max(1, to), at + length);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.linearRampToValueAtTime(loudness, at + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    oscillator.connect(gain).connect(out);
    oscillator.start(at);
    oscillator.stop(at + length + 0.02);
  }

  /** A burst of noise through a filter that sweeps `from`→`to` hertz. `swell` makes it grow instead of fade. */
  function hiss(out: AudioNode, kind: BiquadFilterType, from: number, to: number, at: number, length: number, loudness: number, swell = false): void {
    if (!context || !noise) return;
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const gain = context.createGain();
    source.buffer = noise;
    source.loop = true;
    filter.type = kind;
    filter.Q.value = kind === 'bandpass' ? 1.4 : 0.7;
    filter.frequency.setValueAtTime(from, at);
    filter.frequency.exponentialRampToValueAtTime(Math.max(20, to), at + length);
    if (swell) {
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(loudness, at + length * 0.92);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    } else {
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.linearRampToValueAtTime(loudness, at + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    }
    source.connect(filter).connect(gain).connect(out);
    source.start(at);
    source.stop(at + length + 0.02);
  }

  /** What the blow is made of, heard on top of the impact. */
  function tint(out: AudioNode, colour: SoundColour, at: number, size: number): void {
    switch (colour) {
      case 'fire':
        hiss(out, 'lowpass', 1400, 240, at, 0.45 * size, 0.5);
        tone(out, 'sawtooth', 130, 60, at, 0.3 * size, 0.18);
        break;
      case 'ice':
        tone(out, 'sine', 2093, 2093, at, 0.5 * size, 0.2);
        tone(out, 'sine', 3136, 3136, at + 0.03, 0.4 * size, 0.12);
        hiss(out, 'highpass', 6000, 9000, at, 0.12, 0.18);
        break;
      case 'lightning':
        tone(out, 'square', 1900, 180, at, 0.11, 0.2);
        tone(out, 'square', 2400, 240, at + 0.07, 0.13 * size, 0.16);
        hiss(out, 'highpass', 3000, 7000, at, 0.16 * size, 0.25);
        break;
      case 'arcane':
        tone(out, 'sine', 660, 1320, at, 0.5 * size, 0.2);
        tone(out, 'sine', 990, 1980, at + 0.02, 0.5 * size, 0.14);
        break;
      case 'beam':
        tone(out, 'sawtooth', 440, 880, at, 0.32 * size, 0.14);
        tone(out, 'sine', 1760, 1760, at, 0.3 * size, 0.1);
        break;
      default:
        // A blade through the air.
        hiss(out, 'highpass', 2600, 6500, at, 0.13 * size, 0.35);
    }
  }

  function thump(out: AudioNode, at: number, size: number): void {
    tone(out, 'sine', 170 * (1.2 - 0.2 * size), 42, at, 0.16 + 0.22 * size, Math.min(1, 0.55 + 0.25 * size));
    hiss(out, 'lowpass', 2400, 300, at, 0.07 + 0.08 * size, 0.4);
  }

  // ── Sound effects ──────────────────────────────────────────────────────────

  function effect(cue: SoundCue, at: number, colour: SoundColour, lengthMs: number | undefined): void {
    const out = effectsBus;
    if (!out) return;
    switch (cue) {
      case 'select':
        tone(out, 'triangle', 880, 880, at, 0.07, 0.16);
        break;
      case 'correct':
        tone(out, 'triangle', 784, 784, at, 0.12, 0.2);
        tone(out, 'triangle', 1175, 1175, at + 0.09, 0.22, 0.2);
        break;
      case 'wrong':
        tone(out, 'sawtooth', 196, 104, at, 0.3, 0.14);
        tone(out, 'square', 98, 70, at, 0.3, 0.08);
        break;
      case 'swing':
        hiss(out, 'bandpass', 500, 3200, at, 0.2, 0.42);
        break;
      case 'hit':
        thump(out, at, 0.4);
        tint(out, colour, at, 0.6);
        break;
      case 'skill':
        hiss(out, 'bandpass', 300, 4200, at, 0.38, 0.4);
        for (const [index, note] of [69, 74, 81].entries()) tone(out, 'triangle', hertz(note), hertz(note), at + index * 0.07, 0.25, 0.14);
        break;
      case 'skillHit':
        thump(out, at, 0.7);
        tint(out, colour, at, 1);
        tint(out, colour, at + 0.12, 0.7);
        break;
      case 'ultimateCharge':
      case 'finisherCharge': {
        // Rises for as long as the stage takes to land the blow, and stops just before it.
        const length = Math.max(0.3, Math.min(3, (lengthMs ?? 1200) / 1000) - 0.04);
        const finisher = cue === 'finisherCharge';
        tone(out, 'sawtooth', finisher ? 70 : 110, finisher ? 560 : 880, at, length, 0.12, length * 0.7);
        tone(out, 'sine', finisher ? 35 : 55, finisher ? 140 : 220, at, length, 0.3, length * 0.5);
        hiss(out, 'bandpass', 400, 7000, at, length, 0.3, true);
        break;
      }
      case 'ultimateHit':
      case 'finisherHit': {
        const finisher = cue === 'finisherHit';
        tone(out, 'sine', 130, 30, at, finisher ? 1.4 : 1, 1);
        hiss(out, 'lowpass', 7000, 180, at, finisher ? 1.6 : 1.1, 0.7);
        tint(out, colour, at, 1.4);
        tint(out, colour, at + 0.15, 1);
        for (const note of [62, 69, 74]) tone(out, 'triangle', hertz(note), hertz(note), at, 0.9, 0.1);
        if (finisher) {
          // A bell over the silence that follows.
          tone(out, 'sine', 1320, 1320, at + 0.05, 2.2, 0.16);
          tone(out, 'sine', 1980, 1980, at + 0.05, 1.6, 0.08);
        }
        break;
      }
      case 'victory':
        for (const [index, note] of [62, 69, 74, 81].entries()) tone(out, 'triangle', hertz(note), hertz(note), at + index * 0.13, 0.5, 0.2);
        for (const note of [74, 78, 81]) tone(out, 'triangle', hertz(note), hertz(note), at + 0.55, 1.3, 0.13);
        break;
      case 'defeat':
        for (const [index, note] of [69, 67, 63, 62].entries()) tone(out, 'triangle', hertz(note), hertz(note), at + index * 0.24, 0.7, 0.18);
        tone(out, 'sine', hertz(38), hertz(38), at + 0.72, 1.4, 0.3);
        break;
    }
  }

  // ── Music ──────────────────────────────────────────────────────────────────

  function schedule(): void {
    if (!context || !trackBus || !playing) return;
    const track = TRACKS[playing];
    const length = stepSeconds(track);
    // After a pause the clock has run on: start again from now rather than catching up.
    if (nextTime < context.currentTime) nextTime = context.currentTime + 0.05;
    while (nextTime < context.currentTime + AHEAD_SECONDS) {
      const at = nextTime;
      const lead = track.lead[step % track.lead.length] ?? 0;
      if (lead) {
        // Plucked: a bright start that dies quickly, with a quiet octave on top.
        tone(trackBus, 'triangle', hertz(lead), hertz(lead), at, length * 2.6, 0.3);
        tone(trackBus, 'sine', hertz(lead + 12), hertz(lead + 12), at, length * 1.2, 0.07);
      }
      const bass = track.bass.length ? (track.bass[step % track.bass.length] ?? 0) : 0;
      if (bass) tone(trackBus, 'triangle', hertz(bass), hertz(bass), at, length * 1.8, 0.34);
      if (step % 8 === 0 && track.pad.length) {
        const chord = track.pad[Math.floor(step / 8) % track.pad.length] ?? [];
        for (const note of chord) tone(trackBus, 'sine', hertz(note), hertz(note), at, length * 8, 0.07, length * 2);
      }
      const drum = track.drums ? track.drums[step % track.drums.length] : '.';
      if (drum === 'k') {
        tone(trackBus, 'sine', 120, 46, at, 0.22, 0.6);
        hiss(trackBus, 'lowpass', 900, 200, at, 0.06, 0.2);
      } else if (drum === 's') {
        tone(trackBus, 'triangle', 330, 180, at, 0.09, 0.22);
        hiss(trackBus, 'bandpass', 1800, 1200, at, 0.09, 0.22);
      } else if (drum === 'h') {
        hiss(trackBus, 'highpass', 7000, 9000, at, 0.04, 0.09);
      }
      step = (step + 1) % track.lead.length;
      nextTime += length;
    }
  }

  function stopMusic(): void {
    if (timer !== null) clearInterval(timer);
    timer = null;
    playing = null;
    const old = trackBus;
    trackBus = null;
    if (!old || !context) return;
    // Notes already handed over fade out instead of being cut.
    old.gain.setTargetAtTime(0, context.currentTime, 0.12);
    const gone = old;
    setTimeout(() => gone.disconnect(), 900);
  }

  /** Brings what is heard in line with what is wanted. */
  function follow(): void {
    if (!context || !musicBus) return;
    const should = !asleep && levels.music > 0 ? wanted : null;
    if (should === playing) return;
    stopMusic();
    if (!should) return;
    trackBus = context.createGain();
    trackBus.gain.setValueAtTime(0.0001, context.currentTime);
    trackBus.gain.linearRampToValueAtTime(1, context.currentTime + 0.6);
    trackBus.connect(musicBus);
    playing = should;
    step = 0;
    nextTime = context.currentTime + 0.08;
    schedule();
    timer = setInterval(schedule, TICK_MS);
  }

  function applyLevels(): void {
    if (!context || !effectsBus || !musicBus) return;
    effectsBus.gain.setTargetAtTime(levels.effects, context.currentTime, 0.03);
    musicBus.gain.setTargetAtTime(levels.music * MUSIC_TRIM, context.currentTime, 0.08);
  }

  return {
    unlock() {
      if (failed) return;
      if (!context) {
        try {
          context = makeContext();
        } catch (cause) {
          console.warn('Sound is not available in this browser.', cause);
          context = null;
        }
        if (!context) {
          failed = true;
          return;
        }
        const limiter = context.createDynamicsCompressor();
        limiter.connect(context.destination);
        effectsBus = context.createGain();
        musicBus = context.createGain();
        effectsBus.connect(limiter);
        musicBus.connect(limiter);
        const length = context.sampleRate;
        noise = context.createBuffer(1, length, context.sampleRate);
        const samples = noise.getChannelData(0);
        // Not game logic: this is the hiss itself.
        for (let index = 0; index < length; index++) samples[index] = Math.random() * 2 - 1;
        applyLevels();
      }
      if (!asleep && context.state === 'suspended') void context.resume().catch(() => undefined);
      follow();
    },
    setLevels(next) {
      const clamp = (value: number): number => (Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0);
      levels = { music: clamp(next.music), effects: clamp(next.effects) };
      applyLevels();
      follow();
    },
    play(cue: SoundCue, options: SoundOptions = {}) {
      if (!context || asleep || levels.effects <= 0) return;
      const at = context.currentTime + Math.max(0, options.delayMs ?? 0) / 1000 + 0.01;
      effect(cue, at, options.colour ?? 'slash', options.lengthMs);
    },
    music(track) {
      wanted = track;
      follow();
    },
    suspend() {
      asleep = true;
      follow();
      if (context && context.state === 'running') void context.suspend().catch(() => undefined);
    },
    resume() {
      asleep = false;
      if (context && context.state === 'suspended') void context.resume().catch(() => undefined);
      follow();
    },
    dispose() {
      stopMusic();
      wanted = null;
      const old = context;
      context = null;
      effectsBus = musicBus = null;
      noise = null;
      failed = true;
      if (old && old.state !== 'closed') void old.close().catch(() => undefined);
    },
  };
}
