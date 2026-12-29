import { SIDES, type SideId } from '../../core/battle/side';
import type { CharacterVisual } from '../../core/schemas/character';

/**
 * The rigs the arena knows: joints and movements made for one painting each.
 * The number is the rig's place in the engine. A blade rig runs up to its
 * target; a staff rig stays back and casts.
 */
export const RIGS: ReadonlyMap<string, 0 | 1> = new Map([
  ['momo', 0],
  ['yuki', 1],
]);

export interface ArenaFighter {
  rig: 0 | 1;
  layers: string;
  relief: string;
}

/** Everything the jointed arena needs to be drawn. Paths start at the site root. */
export interface ArenaPlan {
  fighters: Record<SideId, ArenaFighter>;
  /** Folder of the arena's depth layers. */
  layers: string;
}

/**
 * Works out whether a pair of fighters can be shown on the jointed arena.
 * Both need a painting with a known rig, and the arena needs its layers (the
 * arena of the fighter on the left is used, as everywhere else). Returns null
 * otherwise, and the stage falls back to sprites.
 */
export function planArena(fighters: Record<SideId, CharacterVisual>): ArenaPlan | null {
  const layers = fighters.left.arenaLayers ?? fighters.right.arenaLayers;
  if (!layers) return null;
  const planned = {} as Record<SideId, ArenaFighter>;
  for (const side of SIDES) {
    const rig = fighters[side].rig;
    const index = rig ? RIGS.get(rig.key) : undefined;
    if (!rig || index === undefined) return null;
    planned[side] = { rig: index, layers: rig.layers, relief: rig.relief };
  }
  return { fighters: planned, layers: layers.replace(/\/+$/, '') };
}
