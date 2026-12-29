import Phaser from 'phaser';
import type { ElementType } from '../../core/schemas/character';

const SPARK_TEXTURE = 'spark';

export const ELEMENT_COLOURS: Record<ElementType, number> = {
  fire: 0xff6a3d,
  ice: 0x7dd3fc,
  lightning: 0xfde047,
  slash: 0xf8fafc,
  arcane: 0xc084fc,
  beam: 0x4ade80,
};

/** Creates the small glowing dot used by every particle effect. Safe to call more than once. */
export function ensureSparkTexture(scene: Phaser.Scene): void {
  if (scene.textures.exists(SPARK_TEXTURE)) return;
  const g = scene.make.graphics({ x: 0, y: 0 }, false);
  g.fillStyle(0xffffff, 0.35).fillCircle(8, 8, 8);
  g.fillStyle(0xffffff, 1).fillCircle(8, 8, 4);
  g.generateTexture(SPARK_TEXTURE, 16, 16);
  g.destroy();
}

export interface ImpactOptions {
  x: number;
  y: number;
  /** Fighter scale, so effects match the stage size. */
  scale: number;
  colour: number;
  /** The number to show. It comes from the battle result; nothing here computes it. */
  damage: number;
  critical: boolean;
  /** A penalty blow is drawn smaller than an earned attack. */
  heavy: boolean;
  /** Leave out the camera shake and the screen flash. */
  calm: boolean;
}

/** The moment a blow lands: sparks, a shock ring, a floating number and a camera shake. */
export function playImpact(scene: Phaser.Scene, options: ImpactOptions): void {
  const { x, y, scale, colour, damage, critical, heavy, calm } = options;
  const strength = critical ? 1.6 : heavy ? 1 : 0.6;

  const sparks = scene.add.particles(x, y, SPARK_TEXTURE, {
    speed: { min: 90 * scale, max: 380 * scale * strength },
    lifespan: { min: 250, max: 620 },
    scale: { start: 1.1 * scale * strength, end: 0 },
    tint: [colour, 0xffffff],
    blendMode: Phaser.BlendModes.ADD,
    emitting: false,
  });
  sparks.explode(Math.round(18 * strength));
  scene.time.delayedCall(800, () => sparks.destroy());

  const ring = scene.add.graphics({ x, y });
  ring.lineStyle(6, colour, 1).strokeCircle(0, 0, 26 * scale);
  ring.lineStyle(2, 0xffffff, 1).strokeCircle(0, 0, 18 * scale);
  ring.setBlendMode(Phaser.BlendModes.ADD);
  scene.tweens.add({
    targets: ring,
    scale: 2.6 * strength,
    alpha: 0,
    duration: 320,
    ease: 'Cubic.easeOut',
    onComplete: () => ring.destroy(),
  });

  if (damage > 0) {
    const label = scene.add
      .text(x, y - 70 * scale, critical ? `${damage}!` : String(damage), {
        fontFamily: '"Arial Black", "Segoe UI", Arial, sans-serif',
        fontSize: `${Math.round((critical ? 54 : heavy ? 40 : 30) * Math.max(0.6, scale))}px`,
        fontStyle: 'bold',
        color: critical ? '#fde047' : '#ffffff',
        stroke: '#05060f',
        strokeThickness: 7,
      })
      .setOrigin(0.5)
      .setScale(0.4);
    scene.tweens.add({ targets: label, scale: 1, duration: 140, ease: 'Back.easeOut' });
    scene.tweens.add({
      targets: label,
      y: label.y - 70 * scale,
      alpha: 0,
      duration: 900,
      delay: 180,
      ease: 'Quad.easeIn',
      onComplete: () => label.destroy(),
    });
  }

  if (calm) return;
  scene.cameras.main.shake(critical ? 220 : 120, 0.004 * strength);
  if (critical) scene.cameras.main.flash(120, 255, 255, 255);
}

/** A glowing bolt that travels from one point to another, then calls `onArrive`. */
export function playProjectile(
  scene: Phaser.Scene,
  from: { x: number; y: number },
  to: { x: number; y: number },
  scale: number,
  colour: number,
  onArrive: () => void,
): void {
  const orb = scene.add.graphics({ x: from.x, y: from.y });
  orb.fillStyle(colour, 0.35).fillCircle(0, 0, 20 * scale);
  orb.fillStyle(colour, 1).fillCircle(0, 0, 11 * scale);
  orb.fillStyle(0xffffff, 1).fillCircle(0, 0, 5 * scale);
  orb.setBlendMode(Phaser.BlendModes.ADD);

  const trail = scene.add.particles(0, 0, SPARK_TEXTURE, {
    follow: orb,
    speed: 30,
    lifespan: 260,
    scale: { start: 0.9 * scale, end: 0 },
    tint: colour,
    blendMode: Phaser.BlendModes.ADD,
    frequency: 14,
  });

  scene.tweens.add({
    targets: orb,
    x: to.x,
    y: to.y,
    duration: 190,
    ease: 'Quad.easeIn',
    onComplete: () => {
      orb.destroy();
      trail.stop();
      scene.time.delayedCall(300, () => trail.destroy());
      onArrive();
    },
  });
}
