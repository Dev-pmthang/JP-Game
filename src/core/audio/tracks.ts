/**
 * The background music, written as notes. Nothing is recorded: the player
 * turns these into sound. Notes are MIDI numbers (60 is middle C); 0 is a rest.
 */
export interface MusicTrack {
  /** Beats per minute. A step is half a beat. */
  bpm: number;
  /** The tune, one note per step. The length of this voice is the length of the loop. */
  lead: readonly number[];
  /** A low note per step. Shorter voices repeat. */
  bass: readonly number[];
  /** Notes held for a whole bar of eight steps, one chord per bar. */
  pad: readonly (readonly number[])[];
  /** One character per step: `k` low drum, `s` high drum, `h` shaker, `.` nothing. */
  drums: string;
}

export const MUSIC_TRACKS = ['menu', 'battle'] as const;
export type MusicTrackName = (typeof MUSIC_TRACKS)[number];

const _ = 0;

/** Calm plucked arpeggios in the yo scale (D E G A B), for the menus. */
const menu: MusicTrack = {
  bpm: 76,
  // prettier-ignore
  lead: [
    62, 69, 74, _, 71, 69, _, _,
    67, 71, 76, _, 74, 71, _, _,
    64, 69, 76, _, 74, 69, _, _,
    62, 67, 71, _, 69, _, _, _,
    74, 76, 79, _, 76, 74, _, 71,
    69, 71, 74, _, 71, _, 69, _,
    67, 69, 71, _, 74, 71, 69, _,
    62, _, 69, _, 74, _, _, _,
  ],
  // prettier-ignore
  bass: [
    38, _, _, _, _, _, _, _,
    43, _, _, _, _, _, _, _,
    45, _, _, _, _, _, _, _,
    43, _, _, _, 45, _, _, _,
  ],
  pad: [[50, 57, 62], [55, 59, 62], [57, 61, 64], [55, 59, 62]],
  drums: '',
};

/** A driving tune in the in scale (D E♭ G A B♭) over drums, for battles. */
const battle: MusicTrack = {
  bpm: 138,
  // prettier-ignore
  lead: [
    74, _, 74, 75, 74, _, 70, 69,
    67, _, 69, 70, 69, _, _, _,
    74, _, 74, 75, 79, _, 75, 74,
    70, _, 69, 67, 69, _, _, _,
    81, _, 79, 75, 74, _, 75, 79,
    81, _, _, 79, 75, 74, 70, _,
    69, 70, 74, 75, 74, 70, 69, 67,
    62, _, 69, _, 74, _, _, _,
  ],
  // prettier-ignore
  bass: [
    38, _, 38, 38, _, 38, 38, _,
    43, _, 43, 43, _, 43, 43, _,
    38, _, 38, 38, _, 38, 38, _,
    45, _, 45, 45, _, 45, 45, _,
    46, _, 46, 46, _, 46, 46, _,
    43, _, 43, 43, _, 43, 43, _,
    45, _, 45, 45, _, 45, 45, _,
    38, _, 38, 38, _, 38, 45, 45,
  ],
  pad: [[50, 57], [55, 62], [50, 57], [57, 64], [58, 62], [55, 62], [57, 64], [50, 57]],
  drums: 'k.hks.hk' + 'k.hks.hs' + 'k.hks.hk' + 'k.hkssks',
};

export const TRACKS: Record<MusicTrackName, MusicTrack> = { menu, battle };

/** Length of one step of a track, in seconds. */
export const stepSeconds = (track: MusicTrack): number => 30 / track.bpm;

/** The pitch of a MIDI note, in hertz. */
export const hertz = (note: number): number => 440 * 2 ** ((note - 69) / 12);
