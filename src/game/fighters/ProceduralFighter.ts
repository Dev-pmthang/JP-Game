import Phaser from 'phaser';
import type { SideId } from '../../core/battle/side';
import type { CharacterVisual } from '../../core/schemas/character';
import type { AttackOptions, FighterView } from './FighterView';

const DEFAULT_SKIN = '#fde4cf';
const OUTLINE = 0x05060f;
/** Resting angle of the weapon arm: hand forward, toward the opponent. */
const ARM_REST = -0.55;

function hex(colour: string): number {
  return Phaser.Display.Color.HexStringToColor(colour).color;
}

function shade(colour: number, amount: number): number {
  const value = Phaser.Display.Color.ValueToColor(colour);
  return (amount >= 0 ? value.lighten(amount) : value.darken(-amount)).color;
}

/**
 * A stylised fighter drawn entirely from shapes, coloured by the character's
 * palette. Drawn facing right with the origin at the feet; the right-hand
 * fighter is mirrored. Roughly 190 units tall at scale 1.
 */
export class ProceduralFighter implements FighterView {
  private readonly root: Phaser.GameObjects.Container;
  private readonly body: Phaser.GameObjects.Container;
  private readonly frontArm: Phaser.GameObjects.Container;
  private readonly aura: Phaser.GameObjects.Graphics;
  private readonly facing: 1 | -1;
  private tweens: Phaser.Tweens.BaseTween[] = [];
  private home = { x: 0, y: 0, scale: 1 };
  /** Once a fighter is down or celebrating, later animation requests are ignored. */
  private ended = false;
  readonly ranged: boolean;

  constructor(
    private readonly scene: Phaser.Scene,
    visual: CharacterVisual,
    side: SideId,
  ) {
    this.facing = side === 'left' ? 1 : -1;
    this.ranged = visual.style.weapon === 'staff';
    const primary = hex(visual.palette.primary);
    const secondary = hex(visual.palette.secondary);
    const glow = hex(visual.palette.glow);
    const hair = hex(visual.palette.hair ?? visual.palette.secondary);
    const skin = hex(visual.palette.skin ?? DEFAULT_SKIN);

    this.root = scene.add.container(0, 0);
    this.body = scene.add.container(0, 0);

    const shadow = scene.add.graphics();
    shadow.fillStyle(0x000000, 0.5).fillEllipse(0, 3, 110, 18);

    this.aura = scene.add.graphics();
    this.aura.fillStyle(glow, 0.1).fillEllipse(0, -92, 150, 210);
    this.aura.fillStyle(glow, 0.1).fillEllipse(0, -92, 104, 170);
    this.aura.setBlendMode(Phaser.BlendModes.ADD);

    const backArm = scene.add.container(-17, -116, [this.drawArm(shade(primary, -22), skin)]);
    backArm.setRotation(0.32);

    this.frontArm = scene.add.container(17, -116, [
      this.drawWeapon(visual.style.weapon, secondary, glow),
      this.drawArm(primary, skin),
    ]);
    this.frontArm.setRotation(ARM_REST);

    this.body.add([
      backArm,
      this.drawLegs(secondary, glow),
      this.drawTorso(primary, secondary, glow),
      this.drawHead(visual.style.hair, hair, skin, glow),
      this.frontArm,
    ]);
    this.root.add([shadow, this.aura, this.body]);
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

  playAttack({ lunge, special, onImpact, onComplete }: AttackOptions): void {
    if (this.ended) {
      onImpact();
      onComplete();
      return;
    }
    this.resetPose();
    const home = this.home.x;
    const forward = home + lunge * this.facing;
    // A special move winds up further and hangs in the air a little longer.
    const windUp = ARM_REST - (special ? 2.3 : 1.5);
    const swung = ARM_REST + 1.1;
    // Every step states where it starts: Phaser fixes a chained step's starting
    // value when the chain is created, not when the step begins.
    this.tweens = [
      // Wind up, then swing through as the body arrives.
      this.scene.tweens.chain({
        targets: this.frontArm,
        tweens: [
          { rotation: { from: ARM_REST, to: windUp }, duration: 110, ease: 'Quad.easeOut' },
          { rotation: { from: windUp, to: swung }, duration: 110, ease: 'Quad.easeIn' },
          { rotation: { from: swung, to: ARM_REST }, duration: 240, ease: 'Sine.easeOut', delay: 120 },
        ],
      }),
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
    this.tweens = [
      this.scene.tweens.add({
        targets: this.root,
        x: this.home.x - 16 * this.home.scale * this.facing,
        duration: 70,
        ease: 'Quad.easeOut',
        yoyo: true,
        repeat: 1,
        onComplete: () => this.playIdle(),
      }),
      this.scene.tweens.add({ targets: this.body, alpha: 0.35, duration: 60, yoyo: true, repeat: 2 }),
      this.scene.tweens.add({ targets: this.body, rotation: -0.12, duration: 90, yoyo: true }),
    ];
  }

  playDefeat(): void {
    if (this.ended) return;
    this.resetPose();
    this.ended = true;
    this.tweens = [
      // Falls backward, away from the opponent.
      this.scene.tweens.add({ targets: this.body, rotation: -1.5, y: -8, duration: 520, ease: 'Bounce.easeOut' }),
      this.scene.tweens.add({ targets: this.body, alpha: 0.7, duration: 520 }),
      this.scene.tweens.add({ targets: this.aura, alpha: 0, duration: 400 }),
    ];
  }

  playVictory(): void {
    if (this.ended) return;
    this.resetPose();
    this.ended = true;
    this.tweens = [
      this.scene.tweens.add({ targets: this.frontArm, rotation: ARM_REST - 2.2, duration: 260, ease: 'Back.easeOut' }),
      this.scene.tweens.add({ targets: this.body, y: -26, duration: 280, ease: 'Quad.easeOut', yoyo: true, repeat: -1 }),
      this.scene.tweens.add({ targets: this.aura, alpha: 1, duration: 300, yoyo: true, repeat: -1 }),
    ];
  }

  playIdle(): void {
    if (this.ended) return;
    this.resetPose();
    this.tweens = [
      this.scene.tweens.add({
        targets: this.body,
        y: -5,
        duration: 1100,
        ease: 'Sine.easeInOut',
        yoyo: true,
        repeat: -1,
      }),
      this.scene.tweens.add({
        targets: this.frontArm,
        rotation: ARM_REST + 0.09,
        duration: 1100,
        ease: 'Sine.easeInOut',
        yoyo: true,
        repeat: -1,
      }),
      this.scene.tweens.add({
        targets: this.aura,
        alpha: 0.45,
        duration: 1500,
        ease: 'Sine.easeInOut',
        yoyo: true,
        repeat: -1,
      }),
    ];
  }

  destroy(): void {
    this.stopTweens();
    this.root.destroy();
  }

  /** Stops whatever is playing and returns every moving part to its resting place. */
  private resetPose(): void {
    this.stopTweens();
    this.root.setX(this.home.x);
    this.body.setPosition(0, 0).setRotation(0).setAlpha(1);
    this.frontArm.setRotation(ARM_REST);
    this.aura.setAlpha(1);
  }

  private stopTweens(): void {
    // stop() works for single tweens and chains alike and is safe on finished ones.
    // (remove() on a chain means "remove a child tween" and throws without an argument.)
    for (const tween of this.tweens) tween.stop();
    this.tweens = [];
  }

  private drawLegs(secondary: number, glow: number): Phaser.GameObjects.Graphics {
    const g = this.scene.add.graphics();
    const dark = shade(secondary, -10);
    g.fillStyle(dark, 1).fillRoundedRect(-20, -66, 16, 62, 5);
    g.fillStyle(secondary, 1).fillRoundedRect(3, -66, 17, 62, 5);
    // Boots with a neon sole.
    g.fillStyle(OUTLINE, 1).fillRoundedRect(-23, -12, 24, 12, 4).fillRoundedRect(1, -12, 26, 12, 4);
    g.fillStyle(glow, 1).fillRect(-23, -3, 24, 3).fillRect(1, -3, 26, 3);
    return g;
  }

  private drawTorso(primary: number, secondary: number, glow: number): Phaser.GameObjects.Graphics {
    const g = this.scene.add.graphics();
    // Coat: shoulders narrowing to the waist, then a flared hem.
    g.fillStyle(primary, 1).fillPoints(
      [
        new Phaser.Math.Vector2(-25, -124),
        new Phaser.Math.Vector2(25, -124),
        new Phaser.Math.Vector2(21, -74),
        new Phaser.Math.Vector2(34, -44),
        new Phaser.Math.Vector2(-30, -44),
        new Phaser.Math.Vector2(-21, -74),
      ],
      true,
    );
    // Shaded back half gives the flat shapes some volume.
    g.fillStyle(shade(primary, -18), 1).fillPoints(
      [
        new Phaser.Math.Vector2(-25, -124),
        new Phaser.Math.Vector2(-6, -124),
        new Phaser.Math.Vector2(-8, -44),
        new Phaser.Math.Vector2(-30, -44),
        new Phaser.Math.Vector2(-21, -74),
      ],
      true,
    );
    // Sash and neon trim.
    g.fillStyle(secondary, 1).fillRect(-22, -82, 44, 10);
    g.fillStyle(glow, 1).fillRect(-22, -73, 44, 2);
    g.lineStyle(2, glow, 0.9).lineBetween(6, -122, 2, -84);
    g.fillStyle(glow, 1).fillCircle(13, -106, 3);
    return g;
  }

  private drawArm(colour: number, skin: number): Phaser.GameObjects.Graphics {
    const g = this.scene.add.graphics();
    g.fillStyle(colour, 1).fillRoundedRect(-7, -4, 14, 46, 7);
    g.fillStyle(skin, 1).fillCircle(0, 44, 7);
    return g;
  }

  private drawWeapon(
    weapon: CharacterVisual['style']['weapon'],
    secondary: number,
    glow: number,
  ): Phaser.GameObjects.Graphics {
    const g = this.scene.add.graphics();
    g.setPosition(0, 44);
    if (weapon === 'katana') {
      g.setRotation(1.15);
      g.fillStyle(secondary, 1).fillRect(-3, -2, 6, 22);
      g.fillStyle(glow, 1).fillRect(-9, -5, 18, 4);
      g.fillStyle(0xf8fafc, 1).fillPoints(
        [
          new Phaser.Math.Vector2(-3, -5),
          new Phaser.Math.Vector2(3, -5),
          new Phaser.Math.Vector2(3, -100),
          new Phaser.Math.Vector2(-3, -112),
        ],
        true,
      );
      g.lineStyle(2, glow, 0.9).lineBetween(3, -6, 3, -100);
    } else if (weapon === 'staff') {
      g.setRotation(0.75);
      g.fillStyle(secondary, 1).fillRoundedRect(-3, -118, 6, 176, 3);
      g.fillStyle(glow, 0.25).fillCircle(0, -124, 22);
      g.fillStyle(glow, 1).fillCircle(0, -124, 11);
      g.fillStyle(0xffffff, 0.9).fillCircle(-3, -127, 4);
      g.lineStyle(2, glow, 1).strokeCircle(0, -124, 16);
    } else {
      g.fillStyle(secondary, 1).fillCircle(0, 2, 15);
      g.lineStyle(3, glow, 1).strokeCircle(0, 2, 15);
      g.fillStyle(glow, 1).fillCircle(0, 2, 5);
    }
    return g;
  }

  private drawHead(
    style: CharacterVisual['style']['hair'],
    hair: number,
    skin: number,
    glow: number,
  ): Phaser.GameObjects.Container {
    const back = this.scene.add.graphics();
    const face = this.scene.add.graphics();
    const front = this.scene.add.graphics();
    const hairShade = shade(hair, -15);

    // Hair behind the head.
    back.fillStyle(hairShade, 1);
    if (style === 'long') {
      back.fillRoundedRect(-30, -22, 40, 78, 16);
    } else if (style === 'ponytail') {
      back.fillCircle(-22, -16, 11);
      back.fillTriangle(-26, -22, -62, 8, -30, 34);
      back.fillTriangle(-24, -8, -50, 30, -22, 22);
    } else {
      back.fillTriangle(-18, -20, -46, -30, -24, 2);
      back.fillTriangle(-20, -4, -44, 6, -18, 16);
    }
    back.fillCircle(-3, -3, 27);

    // Neck and face.
    face.fillStyle(shade(skin, -12), 1).fillRect(-6, 18, 12, 12);
    face.fillStyle(skin, 1).fillCircle(0, 0, 24);
    // Eyes look toward the opponent: one large, one partly hidden.
    face.fillStyle(OUTLINE, 1).fillEllipse(11, 2, 9, 13).fillEllipse(-3, 2, 6, 11);
    face.fillStyle(glow, 1).fillEllipse(12, 3, 5, 8).fillEllipse(-2, 3, 3, 6);
    face.fillStyle(0xffffff, 1).fillCircle(13, -1, 2);
    face.lineStyle(2, OUTLINE, 1).lineBetween(5, -9, 18, -7);
    face.lineStyle(2, shade(skin, -40), 1).lineBetween(9, 14, 16, 13);

    // Fringe and top of the hair in front of the face.
    front.fillStyle(hair, 1);
    front.slice(0, -2, 26, Phaser.Math.DegToRad(180), Phaser.Math.DegToRad(360), false).fillPath();
    if (style === 'spiky') {
      front.fillTriangle(-22, -14, -30, -44, -6, -24);
      front.fillTriangle(-10, -22, -4, -52, 10, -24);
      front.fillTriangle(4, -22, 22, -46, 22, -16);
    }
    front.fillTriangle(-4, -6, 6, 10, 12, -6);
    front.fillTriangle(8, -6, 20, 6, 25, -6);
    front.fillTriangle(-24, -6, -22, 14, -12, -6);
    // Neon visor band across the forehead.
    front.fillStyle(glow, 1).fillRect(-25, -11, 50, 3);

    return this.scene.add.container(2, -146, [back, face, front]);
  }
}
