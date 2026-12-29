import type { Object3D } from 'three';
import type { Pair } from './fx.js';
import type { Placement } from './paper.js';

export interface CinemaFrame {
  z: number;
  width: number;
  aspect: number;
  /** 0 hides everything; 1 skill, 2 ultimate, 3 finisher. */
  tier: number;
  /** 0 plays the blade's set pieces, 1 the staff's. */
  side: number;
  /** Clip time; negative during the cut-in. */
  t: number;
  /** Time since the move began. */
  T: number;
  places: Pair<Placement>;
  home: Pair<number>;
  gem: { x: number; y: number };
}

/** Set pieces of skills, ultimates and finishers. Returns the camera shake of this frame. */
export function cinema(scene: Object3D): (frame: CinemaFrame) => Pair<number>;
