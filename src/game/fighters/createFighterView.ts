import type Phaser from 'phaser';
import type { SideId } from '../../core/battle/side';
import type { CharacterVisual } from '../../core/schemas/character';
import type { FighterView } from './FighterView';
import { ProceduralFighter } from './ProceduralFighter';

/**
 * Chooses how a character is drawn. Sprite-sheet and atlas characters are not
 * loaded yet, so they fall back to the procedural drawing in their palette:
 * missing or unsupported art never stops a battle.
 */
export function createFighterView(scene: Phaser.Scene, visual: CharacterVisual, side: SideId): FighterView {
  if (visual.type !== 'procedural') {
    console.warn(`Fighter visual type "${visual.type}" is not supported yet; using the procedural fallback.`);
  }
  return new ProceduralFighter(scene, visual, side);
}
