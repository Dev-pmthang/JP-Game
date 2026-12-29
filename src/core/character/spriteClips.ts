import { ANIMATION_STATES, type AnimationState, type CharacterVisual } from '../schemas/character';

export interface SpriteClip {
  /** First and last frame, counted from 0 along the sheet, row by row. */
  start: number;
  end: number;
  frameRate: number;
  /** -1 loops for ever; 0 plays once. */
  repeat: number;
}

export interface SpriteSheetPlan {
  sheet: string;
  frameWidth: number;
  frameHeight: number;
  /** A clip for every state, so the stage never has to ask whether one exists. */
  clips: Record<AnimationState, SpriteClip>;
  /** The states the art really supplies. The others borrow a clip and are helped out with movement. */
  supplied: ReadonlySet<AnimationState>;
}

/** Which clip stands in for a state the art does not supply, in order of preference. */
const STAND_INS: Record<AnimationState, readonly AnimationState[]> = {
  idle: [],
  attack: ['skill', 'idle'],
  skill: ['attack', 'idle'],
  hit: ['idle'],
  victory: ['idle'],
  defeat: ['hit', 'idle'],
};

/**
 * Works out how a character's sprite sheet is played. Returns null when the
 * character has no usable sheet, in which case it is drawn by code instead.
 *
 * Only `idle` is required. A sheet with three frames (ready, striking, struck)
 * is enough: every other state falls back to the nearest one it has.
 */
export function planSpriteSheet(visual: CharacterVisual): SpriteSheetPlan | null {
  if (visual.type !== 'spritesheet') return null;
  const { sheet, frameWidth, frameHeight, animations } = visual;
  if (!sheet || !frameWidth || !frameHeight) return null;
  const idle = animations?.idle;
  if (!idle) return null;

  const supplied = new Set<AnimationState>();
  const own = (state: AnimationState): SpriteClip | undefined => {
    const clip = animations[state];
    if (!clip) return undefined;
    const [first, last] = clip.frames;
    return {
      start: Math.min(first, last),
      end: Math.max(first, last),
      frameRate: clip.frameRate,
      // Standing ready and celebrating go on until something else happens, whatever the file says.
      repeat: state === 'idle' ? -1 : state === 'victory' ? -1 : 0,
    };
  };

  const clips = {} as Record<AnimationState, SpriteClip>;
  for (const state of ANIMATION_STATES) {
    let clip = own(state);
    if (clip) supplied.add(state);
    for (const standIn of STAND_INS[state]) {
      if (clip) break;
      clip = own(standIn);
      // A borrowed clip is shown once, then the fighter goes back to standing ready.
      if (clip) clip = { ...clip, repeat: 0 };
    }
    // `idle` exists, and every list of stand-ins ends with it.
    clips[state] = clip as SpriteClip;
  }
  return { sheet, frameWidth, frameHeight, clips, supplied };
}

/** Keeps a clip inside a sheet that turned out to hold fewer frames than the data says. */
export function clampClip(clip: SpriteClip, frameCount: number): SpriteClip {
  const last = Math.max(0, frameCount - 1);
  return { ...clip, start: Math.min(clip.start, last), end: Math.min(clip.end, last) };
}
