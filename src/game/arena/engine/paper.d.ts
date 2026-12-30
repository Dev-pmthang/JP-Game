import type { BufferGeometry, Group, Mesh, Object3D, ShaderMaterial, Texture, Vector3 } from 'three';

export type ClipName = 'Attack' | 'Attack2' | 'Critical' | 'Finish' | 'Hit' | 'Defeat' | 'Victory';

/** One clip of a rig. `len` is its length in seconds. */
export interface Clip {
  len: number;
}

/** Clips by rig: 0 is the blade rig, 1 the staff rig. */
export const CLIP: Record<ClipName, Clip>[];

/** The joint values of the current frame. `go` is how far along its run to the opponent the fighter is. */
export interface Pose {
  go: number;
  y: number;
  fade: number;
  glow: number;
}

/** Where a fighter ended up this frame. `ground` fades its shadow as it leaves the floor or dissolves. */
export interface Placement {
  x: number;
  ground: number;
}

type Card = Mesh<BufferGeometry, ShaderMaterial>;

/** A painting in one piece: how it stands in its picture. It is turned to face its opponent by itself. */
export interface OnePiece {
  /** `slash` moves like the blade rig, `shot` like the staff rig. */
  way: 'slash' | 'shot';
  /** Colours of its after-images and glow, as numbers like 0xff3f86. */
  c1: number;
  c2: number;
  /** Which way the painted figure looks: 1 right, -1 left. */
  face: 1 | -1;
  /** Where the feet are, in pixels from the left edge. */
  foot: number;
  /** The seat it stands on: 0 left, 1 right. */
  side: number;
  /** Set for a fighter drawn frame by frame; the texture is then its sheet of frames. */
  frames?: FrameSheet;
}

/** Frames of a run and when each begins, as a share of the move from 0 to 1. */
export interface FrameRun {
  frames: number[];
  at: number[];
}

/** A sheet of drawn poses, all on one canvas size, numbered row by row from the top left. */
export interface FrameSheet {
  /** Size of one frame in pixels. */
  size: [number, number];
  columns: number;
  count: number;
  /** Where the feet are in a frame, in pixels from its top left. */
  origin: [number, number];
  /** Height of the standing figure in pixels. */
  height: number;
  /** The frame shown standing still, after winning and after falling. */
  stand: number;
  cheer: number;
  down: number;
  attack: FrameRun;
  /** Without these the skill plays the attack, the big moves play the skill, and a blow bends the standing frame. */
  skill?: FrameRun;
  ultimate?: FrameRun;
  hit?: FrameRun;
}

export class Fighter {
  /**
   * @param rig 0 for the blade painting, 1 for the staff painting. Ignored when `design` is given.
   * @param design Makes the painting a single cut-out instead of one of the two jointed ones.
   * @param flip -1 mirrors a jointed painting, for a fighter standing on the side it was not drawn for.
   */
  constructor(scene: Object3D, rig: number, map: Texture, relief: Texture, design?: OnePiece, flip?: 1 | -1);
  /** True for a painting in one piece. */
  readonly one: boolean;
  readonly i: number;
  readonly p: Pose;
  readonly root: Group;
  readonly body: Card;
  readonly ghosts: Card[];
  readonly trail: unknown[];
  /** How fast the weapon is turning; drives the width of the blade's arc. */
  swing: number;
  /** The camera's angle around the stage, set before `set`. */
  view: number;
  /** Chooses the pose: a clip and its time, with a hit reaction laid over it when `hurt` is a time. */
  set(name: ClipName | null, t: number, hurt: number | null, time: number, dt: number): this;
  place(x: number, zoom: number, yaw: number, dt: number, lite: boolean): Placement;
  front(on: boolean): void;
  /** Writes both ends of the blade at time `t` of a clip into `out`, in the canonical (unmirrored) stage. */
  blade(name: ClipName, t: number, out: Float32Array, n: number, x: number, travel: number, zoom: number): number;
  /** World position of the weapon's tip. */
  tip(out: Vector3): Vector3;
}
