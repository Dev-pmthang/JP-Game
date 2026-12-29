import Phaser from 'phaser';
import { SIDES, type SideId } from '../../core/battle/side';
import type { CharacterVisual } from '../../core/schemas/character';
import { drawBackdrop } from '../effects/drawBackdrop';
import { createFighterView } from '../fighters/createFighterView';
import type { FighterView } from '../fighters/FighterView';

export interface StageSetup {
  fighters: Record<SideId, CharacterVisual>;
  onReady(): void;
}

/** Where each fighter's feet rest, as fractions of the stage size. */
const GROUND_LINE = 0.9;
const FIGHTER_X: Record<SideId, number> = { left: 0.26, right: 0.74 };
/** Height of a procedural fighter at scale 1, including weapon reach. */
const FIGHTER_HEIGHT = 240;

/** The arena with both fighters. It only draws; it holds no battle rules. */
export class StageScene extends Phaser.Scene {
  private backdrop!: Phaser.GameObjects.Graphics;
  private fighters: Partial<Record<SideId, FighterView>> = {};

  constructor(private readonly setup: StageSetup) {
    super('stage');
  }

  create(): void {
    this.backdrop = this.add.graphics();
    for (const side of SIDES) {
      this.fighters[side] = createFighterView(this, this.setup.fighters[side], side);
    }
    this.layout();
    this.scale.on(Phaser.Scale.Events.RESIZE, this.layout, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off(Phaser.Scale.Events.RESIZE, this.layout, this);
      for (const side of SIDES) this.fighters[side]?.destroy();
      this.fighters = {};
    });
    this.setup.onReady();
  }

  private layout(): void {
    const { width, height } = this.scale.gameSize;
    if (width <= 0 || height <= 0) return;
    drawBackdrop(this.backdrop, width, height);

    // Fighters fill most of the stage height, but never so wide that they overlap.
    const scale = Phaser.Math.Clamp(Math.min((height * 0.78) / FIGHTER_HEIGHT, width / 520), 0.3, 2.4);
    for (const side of SIDES) {
      this.fighters[side]?.setHome(width * FIGHTER_X[side], height * GROUND_LINE, scale);
    }
  }
}
