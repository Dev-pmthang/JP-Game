import type { SoundColour, SoundCue } from '../../core/audio/cues';
import type { MusicTrackName } from '../../core/audio/tracks';

export interface SoundOptions {
  /** What the sound is made of: fire crackles, ice rings. */
  colour?: SoundColour;
  /** When to play it, in ms from now. */
  delayMs?: number;
  /** For sounds that build up: how long they have. */
  lengthMs?: number;
}

/** Loudness from 0 (silent) to 1. */
export interface SoundLevels {
  music: number;
  effects: number;
}

/**
 * Makes the game's sound. Browsers only allow sound after the player has
 * pressed something, so nothing is heard before `unlock`.
 */
export interface AudioPlayer {
  /** Call from a key press or a click. Until then every other call is remembered or ignored, never an error. */
  unlock(): void;
  setLevels(levels: SoundLevels): void;
  /** Plays a sound effect. Ignored while locked or while effects are silent. */
  play(cue: SoundCue, options?: SoundOptions): void;
  /** Chooses the background music; null stops it. The same track again changes nothing. */
  music(track: MusicTrackName | null): void;
  /** Falls silent while the page is not being looked at. */
  suspend(): void;
  resume(): void;
  dispose(): void;
}

/** A player that makes no sound: for tests and for browsers without Web Audio. */
export function createSilentAudioPlayer(): AudioPlayer {
  const nothing = (): void => undefined;
  return { unlock: nothing, setLevels: nothing, play: nothing, music: nothing, suspend: nothing, resume: nothing, dispose: nothing };
}
