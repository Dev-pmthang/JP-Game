import type { Object3D } from 'three';
import type { ClipName, Placement } from './paper.js';

export type Pair<T> = [T, T];

export interface EffectsFrame {
  time: number;
  width: number;
  zoom: number;
  /** Distance of each fighter's home from the middle. */
  x: number;
  lite: boolean;
  art: boolean;
  /** A blow is being shown. */
  show: boolean;
  dt: number;
  /** Who is attacking. Index 0 is drawn as the blade, index 1 as the staff. */
  hit: Pair<number>;
  tier: Pair<number>;
  names: Pair<ClipName>;
  places: Pair<Placement>;
  end: boolean;
  winner: number;
  /** The tip of the staff. */
  gem: { x: number; y: number };
}

/** Effects of ordinary blows. Returns the camera shake of this frame. */
export function effects(scene: Object3D): (frame: EffectsFrame) => Pair<number>;

/** A ribbon swept through the air. `shape` writes two points for each position along it. */
export function ribbon(
  scene: Object3D,
): (on: boolean, fade: number, shape: (u: number, out: Float32Array, n: number) => void, tone: number, edge: number) => void;
