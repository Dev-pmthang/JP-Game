import type Phaser from 'phaser';
import type { SideId } from '../../core/battle/side';
import { planSpriteSheet } from '../../core/character/spriteClips';
import type { CharacterVisual } from '../../core/schemas/character';
import type { FighterView } from './FighterView';
import { ProceduralFighter } from './ProceduralFighter';
import { sheetKey, SpriteFighter } from './SpriteFighter';

/**
 * Chooses how a character is drawn. A character with a sprite sheet that has
 * loaded is shown from its artwork. Everything else, including a sheet that is
 * missing, incomplete or failed to load, is drawn by code in the character's
 * palette: missing art never stops a battle.
 */
export function createFighterView(scene: Phaser.Scene, visual: CharacterVisual, side: SideId): FighterView {
  if (visual.type === 'procedural') return new ProceduralFighter(scene, visual, side);

  const plan = planSpriteSheet(visual);
  if (plan && scene.textures.exists(sheetKey(side))) return new SpriteFighter(scene, visual, side, plan);

  console.warn(
    visual.type === 'atlas'
      ? 'Atlas artwork is not supported yet; drawing this fighter by code.'
      : 'The sprite sheet of this fighter is incomplete or could not be loaded; drawing the fighter by code.',
  );
  return new ProceduralFighter(scene, visual, side);
}