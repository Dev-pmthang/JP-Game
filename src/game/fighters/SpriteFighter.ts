import type Phaser from 'phaser';
import type { SideId } from '../../core/battle/side';
import { clampClip, type SpriteSheetPlan } from '../../core/character/spriteClips';
import type { AnimationState, CharacterVisual } from '../../core/schemas/character';
import type { AttackOptions, FighterView } from './FighterView';

/** Height a fighter is drawn at when the stage scale is 1, matching the procedural fighters. */
const HEIGHT_AT_SCALE_1 = 220;
/** A close-up is drawn taller, and starts below the ground line so that it rises from the edge of the arena. */
const BUST_HEIGHT_AT_SCALE_1 = 270;
const BUST_SINK = 31;

/** The texture a side's sheet is loaded under. */
export function sheetKey(side: SideId): string {
  return `fighter-sheet-${side}`;
}

/**
 * A fighter shown from the character's own artwork: a sheet of equally sized
 * frames, drawn facing right with the feet at the bottom centre of each frame.
 * States the artwork does not supply are helped out with movement, so a sheet
 * of three frames (ready, striking, struck) already plays a whole battle.
 * Artwork framed as a close-up (`framing: "bust"`) is drawn larger and
 * without a shadow, and a fallen fighter is dimmed instead of toppled.
 */
export class SpriteFighter implements FighterView {
  private readonly root: Phaser.GameObjects.Container;
  private readonly sprite: Phaser.GameObjects.Sprite;
  private readonly facing: 1 | -1;
  private readonly key: string;
  private tweens: Phaser.Tweens.BaseTween[] = [];
  private home = { x: 0, y: 0, scale: 1 };
  private ended = false;
  private readonly bust: boolean;
  /** Where the sprite rests inside its container. */
  private readonly restY: number;
  readonly ranged: boolean;

  constructor(
    private readonly scene: Phaser.Scene,
    visual: CharacterVisual,
    side: SideId,
    private readonly plan: SpriteSheetPlan,
  ) {
    this.facing = side === 'left' ? 1 : -1;
    this.ranged = visual.style.weapon === 'staff';
    this.key = sheetKey(side);
    this.bust = visual.framing === 'bust';
    this.restY = this.bust ? BUST_SINK : 0;

    // The file may hold fewer frames than the data promises; never ask for one that is not there.
    const frameCount = scene.textures.get(this.key).frameTotal - 1;
    for (const state of Object.keys(plan.clips) as AnimationState[]) {
      const clip = clampClip(plan.clips[state], frameCount);
      const animationKey = this.animationKey(state);
      if (scene.anims.exists(animationKey)) scene.anims.remove(animationKey);
      scene.anims.create({
        key: animationKey,
        frames: scene.anims.generateFrameNumbers(this.key, { start: clip.start, end: clip.end }),
        frameRate: clip.frameRate,
        repeat: clip.repeat,
      });
    }

    this.sprite = scene.add.sprite(0, this.restY, this.key, 0).setOrigin(0.5, 1);
    this.sprite.setScale((this.bust ? BUST_HEIGHT_AT_SCALE_1 : HEIGHT_AT_SCALE_1) / plan.frameHeight);
    this.root = scene.add.container(0, 0, [this.sprite]);
    if (!this.bust) {
      const shadow = scene.add.graphics();
      shadow.fillStyle(0x000000, 0.5).fillEllipse(0, 3, 110, 18);
      this.root.addAt(shadow, 0);
    }
    this.playIdle();
  }

  setHome(x: number, y: number, scale: number): void {
    this.home = { x, y, scale };
    this.root.setPosition(x, y);
    this.root.setScale(scale * this.facing, scale);
  }

  getHome(): { x: number; y: number; scale: number } {
    return { ...this.home };
  }

  playIdle(): void {
    if (this.ended) return;
    this.resetPose();
    this.sprite.play(this.animationKey('idle'));
    // A single still frame is given a slow breath, so the fighter is not frozen.
    if (this.plan.clips.idle.start === this.plan.clips.idle.end) {
      this.tweens = [
        this.scene.tweens.add({ targets: this.sprite, y: this.restY - 4, duration: 1100, ease: 'Sine.easeInOut', yoyo: true, repeat: -1 }),
      ];
    }
  }

  playAttack({ lunge, special, onImpact, onComplete }: AttackOptions): void {
    if (this.ended) {
      onImpact();
      onComplete();
      return;
    }
    this.resetPose();
    this.sprite.play(this.animationKey(special ? 'skill' : 'attack'));
    const home = this.home.x;
    const forward = home + lunge * this.facing;
    this.tweens = [
      this.scene.tweens.chain({
        targets: this.root,
        tweens: [
          { x: { from: home, to: forward }, duration: 210, ease: 'Cubic.easeIn', onComplete: onImpact },
          { x: { from: forward, to: home }, duration: 260, ease: 'Cubic.easeOut', delay: special ? 220 : 110 },
        ],
        onComplete: () => {
          this.playIdle();
          onComplete();
        },
      }),
    ];
  }

  playHit(): void {
    if (this.ended) return;
    this.resetPose();
    this.sprite.play(this.animationKey('hit'));
    this.tweens = [
      this.scene.tweens.add({
        targets: this.root,
        x: this.home.x - 16 * this.home.scale * this.facing,
        duration: 70,
        ease: 'Quad.easeOut',
        yoyo: true,
        repeat: 1,
        // Held a moment longer than the recoil, so the struck frame can be seen.
        completeDelay: 260,
        onComplete: () => this.playIdle(),
      }),
      this.scene.tweens.add({ targets: this.sprite, alpha: 0.4, duration: 60, yoyo: true, repeat: 2 }),
    ];
  }

  playDefeat(): void {
    if (this.ended) return;
    this.resetPose();
    this.ended = true;
    this.sprite.play(this.animationKey('defeat'));
    if (this.bust) {
      // A close-up cannot fall over: it sinks a little and loses its colour.
      this.sprite.setTint(0x8f8fa3);
      this.tweens = [
        this.scene.tweens.add({ targets: this.sprite, alpha: 0.72, y: this.restY + 14, duration: 520, ease: 'Quad.easeOut' }),
      ];
      return;
    }
    // Artwork with its own fallen pose is left to speak for itself.
    if (this.plan.supplied.has('defeat')) return;
    this.tweens = [
      this.scene.tweens.add({ targets: this.sprite, rotation: -1.35, duration: 520, ease: 'Bounce.easeOut' }),
      this.scene.tweens.add({ targets: this.sprite, alpha: 0.7, duration: 520 }),
    ];
  }

  playVictory(): void {
    if (this.ended) return;
    this.resetPose();
    this.ended = true;
    this.sprite.play(this.animationKey('victory'));
    this.tweens = [
      this.scene.tweens.add({ targets: this.sprite, y: this.restY - (this.bust ? 12 : 24), duration: this.bust ? 420 : 280, ease: 'Quad.easeOut', yoyo: true, repeat: -1 }),
    ];
  }

  destroy(): void {
    this.stopTweens();
    this.root.destroy();
  }

  private animationKey(state: AnimationState): string {
    return `${this.key}-${state}`;
  }

  private resetPose(): void {
    this.stopTweens();
    this.root.setX(this.home.x);
    this.sprite.setPosition(0, this.restY).setRotation(0).setAlpha(1);
  }

  private stopTweens(): void {
    for (const tween of this.tweens) tween.stop();
    this.tweens = [];
  }
}
