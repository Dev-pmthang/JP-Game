import type { Group, Object3D } from 'three';

/** The spell lighting the arena: strength, how far the shrine falls into shade, where it is and its colour. */
export interface SpellLight {
  k: number;
  dark: number;
  x: number;
  c: number;
}

export interface Shrine {
  root: Group;
  /** Resolves when all four layers are loaded. */
  ready: Promise<void>;
  /** Brightness of lantern `i` at time `t`. */
  flicker(i: number, t: number): number;
  draw(on: boolean, t: number, blur: number, cast: SpellLight, lite: boolean): void;
}

/** @param url Where a layer (`far`, `gate`, `trees`, `lamps`) is served from. */
export function arena(scene: Object3D, eye: number, dist: number, url: (layer: string) => string): Shrine;
