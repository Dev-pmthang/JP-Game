import Phaser from 'phaser';
import { opponentOf, SIDES, type SideId } from '../../core/battle/side';
import type { BattleResult, HitInfo } from '../../core/battle/types';
import type { CharacterVisual } from '../../core/schemas/character';
import { drawBackdrop } from '../effects/drawBackdrop';
import { ELEMENT_COLOURS, ensureSparkTexture, playImpact, playProjectile } from '../effects/impact';
import { playSkillEffect } from '../effects/skillEffects';
import { planSpriteSheet } from '../../core/character/spriteClips';
import { createFighterView } from '../fighters/createFighterView';
import { sheetKey } from '../fighters/SpriteFighter';
import type { FighterView } from '../fighters/FighterView';

export interface StageSetup {
  fighters: Record<SideId, CharacterVisual>;
  reducedMotion: boolean;
  onReady(): void;
}

/** Where each fighter's feet rest, as fractions of the stage size. */
const GROUND_LINE = 0.9;
const FIGHTER_X: Record<SideId, number> = { left: 0.26, right: 0.74 };
/** Height of a procedural fighter at scale 1, including weapon reach. */
const FIGHTER_HEIGHT = 240;
/** Height of a fighter's chest above its feet at scale 1: where blows land. */
const CHEST_HEIGHT = 100;

/**
 * The arena with both fighters. It plays back what the battle has already
 * decided: every number it shows is handed to it, and it holds no rules.
 */
export class StageScene extends Phaser.Scene {
  private backdrop!: Phaser.GameObjects.Graphics;
  private fighters: Partial<Record<SideId, FighterView>> = {};

  constructor(private readonly setup: StageSetup) {
    super('stage');
  }

  /** Loads the artwork of fighters that have a sprite sheet. A sheet that fails to load is simply absent. */
  preload(): void {
    for (const side of SIDES) {
      const plan = planSpriteSheet(this.setup.fighters[side]);
      if (!plan) continue;
      // Paths in the character data start at the site root, wherever the site is hosted.
      this.load.spritesheet(sheetKey(side), new URL(plan.sheet, document.baseURI).href, {
        frameWidth: plan.frameWidth,
        frameHeight: plan.frameHeight,
      });
    }
  }

  create(): void {
    ensureSparkTexture(this);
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

  /** Plays one blow: the attacker strikes, the target reacts, then `onComplete` is called. */
  playHit(hit: HitInfo, onComplete: () => void): void {
    const attacker = this.fighters[hit.attacker];
    const target = this.fighters[hit.target];
    if (!attacker || !target) {
      onComplete();
      return;
    }

    const from = attacker.getHome();
    const to = target.getHome();
    const direction = hit.attacker === 'left' ? 1 : -1;
    const gap = Math.abs(to.x - from.x);
    const chest = { x: to.x, y: to.y - CHEST_HEIGHT * to.scale };
    const colour = ELEMENT_COLOURS[hit.skill?.element ?? 'slash'];

    const land = (): void => {
      playImpact(this, {
        ...chest,
        scale: to.scale,
        colour,
        damage: hit.hpLost > 0 ? hit.damage : 0,
        critical: hit.critical,
        heavy: hit.kind === 'attack',
        calm: this.setup.reducedMotion,
      });
      // A skill's own drawing is kept for earned attacks; a penalty blow is plain.
      if (hit.kind === 'attack' && hit.skill) {
        playSkillEffect(this, hit.skill.effect, { ...chest, scale: to.scale, colour, direction });
      }
      if (hit.ko) target.playDefeat();
      else target.playHit();
    };

    attacker.playAttack({
      special: hit.kind === 'attack' && hit.critical,
      // Melee fighters close the distance; ranged fighters step forward and fire.
      lunge: attacker.ranged ? 36 * from.scale : Math.max(0, gap - 120 * from.scale),
      onImpact: () => {
        if (!attacker.ranged) return land();
        const muzzle = { x: from.x + direction * 70 * from.scale, y: from.y - CHEST_HEIGHT * from.scale };
        playProjectile(this, muzzle, chest, from.scale, colour, land);
      },
      onComplete,
    });
  }

  /** Shows how the battle ended. A knocked-out fighter is already down. */
  playEnding(result: Pick<BattleResult, 'winner' | 'reason'>): void {
    if (result.winner === null) return;
    this.fighters[result.winner]?.playVictory();
    if (result.reason !== 'ko') this.fighters[opponentOf(result.winner)]?.playDefeat();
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
