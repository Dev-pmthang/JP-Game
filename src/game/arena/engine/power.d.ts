import type { Object3D } from 'three';
import type { Pair } from './fx.js';
import type { Placement } from './paper.js';

/** What the moves of a fighter painted in one piece are drawn from. Colours are numbers like 0xff3f86. */
export interface PowerDesign {
  c1: number;
  c2: number;
  /** `slash` closes in with claws of light, `shot` throws from where it stands. */
  way: 'slash' | 'shot';
  /** The shape of the skill. */
  skill: 'cyclone' | 'fan' | 'rain' | 'rise' | 'rings';
  /** What the air fills with. */
  bit: string;
}

export interface PowerFrame {
  /** Null draws nothing. */
  hero: PowerDesign | null;
  on: boolean;
  /** 0 ordinary blow, 1 skill, 2 ultimate, 3 finisher. */
  tier: number;
  /** The seat of the fighter whose move this is: 0 left, 1 right. */
  side: number;
  /** Clip time; negative during the cut-in. */
  t: number;
  /** Time since the move began. */
  T: number;
  z: number;
  width: number;
  aspect: number;
  places: Pair<Placement>;
  home: Pair<number>;
  /** Where thrown things start: the tip of the weapon. */
  gem: { x: number; y: number };
}

/** The four moves of a fighter painted in one piece, for either side. Returns the camera shake of this frame. */
export function powers(scene: Object3D): (frame: PowerFrame) => Pair<number>;
