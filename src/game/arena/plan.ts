import { SIDES, type SideId } from '../../core/battle/side';
import { CUTOUT_RIG, type CharacterVisual, type Cutout } from '../../core/schemas/character';

/**
 * The jointed rigs the arena knows: joints and movements made for one painting each.
 * The number is the rig's place in the engine. A blade rig runs up to its
 * target; a staff rig stays back and casts.
 *
 * A painting in one piece needs no entry here: its rig key is `cutout` and
 * its data says how it stands and fights. It borrows the movements of the
 * blade rig when it closes in and of the staff rig when it throws.
 */
export const RIGS: ReadonlyMap<string, 0 | 1> = new Map([
  ['momo', 0],
  ['yuki', 1],
]);

export interface ArenaFighter {
  rig: 0 | 1;
  layers: string;
  relief: string;
  /** Set for a painting in one piece. */
  cutout?: Cutout;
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
    if (!rig) return null;
    if (rig.key === CUTOUT_RIG) {
      if (!rig.cutout) return null;
      // A fighter drawn frame by frame shows its sheet of frames instead of its painting.
      planned[side] = { rig: rig.cutout.way === 'slash' ? 0 : 1, layers: rig.cutout.frames?.sheet ?? rig.layers, relief: rig.relief, cutout: rig.cutout };
      continue;
    }
    const index = RIGS.get(rig.key);
    if (index === undefined) return null;
    planned[side] = { rig: index, layers: rig.layers, relief: rig.relief };
  }
  return { fighters: planned, layers: layers.replace(/\/+$/, '') };
}
