import Phaser from 'phaser';
import { isSkillEffectName, type SkillEffectName } from '../../core/character/skillEffects';

export interface SkillEffectOptions {
  /** Where the blow lands. */
  x: number;
  y: number;
  scale: number;
  colour: number;
  /** 1 when the attacker is on the left, -1 when on the right. */
  direction: 1 | -1;
}

type SkillEffect = (scene: Phaser.Scene, options: SkillEffectOptions) => void;

function fadeOut(scene: Phaser.Scene, target: Phaser.GameObjects.Graphics, duration: number, to: object = {}): void {
  scene.tweens.add({ targets: target, alpha: 0, duration, ease: 'Cubic.easeIn', ...to, onComplete: () => target.destroy() });
}

/** One blade stroke through (x, y): a bright core inside a coloured glow, drawn in over a few frames. */
function stroke(scene: Phaser.Scene, options: SkillEffectOptions, angle: number, length: number, delay = 0): void {
  const { x, y, scale, colour } = options;
  const blade = scene.add.graphics({ x, y });
  const half = (length * scale) / 2;
  // A lens shape: wide in the middle, pointed at both ends.
  const lens = (width: number): Phaser.Math.Vector2[] => [
    new Phaser.Math.Vector2(-half, 0),
    new Phaser.Math.Vector2(0, -width * scale),
    new Phaser.Math.Vector2(half, 0),
    new Phaser.Math.Vector2(0, width * scale),
  ];
  blade.fillStyle(colour, 0.55).fillPoints(lens(13), true);
  blade.fillStyle(0xffffff, 1).fillPoints(lens(4.5), true);
  blade.setBlendMode(Phaser.BlendModes.ADD).setRotation(angle).setScale(0.05, 1).setAlpha(0);
  scene.tweens.add({ targets: blade, scaleX: 1, alpha: 1, duration: 90, delay, ease: 'Cubic.easeOut' });
  fadeOut(scene, blade, 300, { delay: delay + 150, scaleY: 0.2 });
}

function starPoints(outer: number, inner: number, points: number): Phaser.Math.Vector2[] {
  return Array.from({ length: points * 2 }, (_, index) => {
    const radius = index % 2 === 0 ? outer : inner;
    const angle = (index * Math.PI) / points - Math.PI / 2;
    return new Phaser.Math.Vector2(Math.cos(angle) * radius, Math.sin(angle) * radius);
  });
}

/** A single rising cut. */
const fireSlash: SkillEffect = (scene, options) => {
  stroke(scene, options, -0.6 * options.direction, 210);
};

/** Two cuts that cross on the target, the second a beat after the first. */
const crossSlash: SkillEffect = (scene, options) => {
  stroke(scene, options, -0.75 * options.direction, 300);
  stroke(scene, options, 0.75 * options.direction, 300, 90);
};

/** A jagged bolt from above the stage down to the target. */
const lightningBolt: SkillEffect = (scene, options) => {
  const { x, y, scale, colour } = options;
  const bolt = scene.add.graphics();
  // A fixed zigzag: the same bolt every time, so nothing here depends on chance.
  const offsets = [0, 26, -18, 22, -24, 12, 0];
  const top = y - 330 * scale;
  const path = offsets.map(
    (offset, index) => new Phaser.Math.Vector2(x + offset * scale, top + ((y - top) * index) / (offsets.length - 1)),
  );
  bolt.lineStyle(12 * scale, colour, 0.5).strokePoints(path);
  bolt.lineStyle(4 * scale, 0xffffff, 1).strokePoints(path);
  bolt.setBlendMode(Phaser.BlendModes.ADD);
  fadeOut(scene, bolt, 260, { delay: 70 });
};

/** A ring of stars thrown outward from the target, around one large star. */
const starBurst: SkillEffect = (scene, options) => {
  const { x, y, scale, colour } = options;
  lightningBolt(scene, options);

  const centre = scene.add.graphics({ x, y });
  centre.fillStyle(colour, 0.6).fillPoints(starPoints(70 * scale, 30 * scale, 5), true);
  centre.fillStyle(0xffffff, 1).fillPoints(starPoints(38 * scale, 16 * scale, 5), true);
  centre.setBlendMode(Phaser.BlendModes.ADD).setScale(0.2);
  scene.tweens.add({ targets: centre, scale: 1.25, rotation: 0.9, duration: 260, ease: 'Back.easeOut' });
  fadeOut(scene, centre, 260, { delay: 240 });

  const count = 8;
  for (let index = 0; index < count; index += 1) {
    const angle = (index * Math.PI * 2) / count;
    const star = scene.add.graphics({ x, y });
    star.fillStyle(index % 2 === 0 ? colour : 0xffffff, 1).fillPoints(starPoints(15 * scale, 6.5 * scale, 5), true);
    star.setBlendMode(Phaser.BlendModes.ADD);
    scene.tweens.add({
      targets: star,
      x: x + Math.cos(angle) * 150 * scale,
      y: y + Math.sin(angle) * 110 * scale,
      rotation: 2.4,
      alpha: 0,
      duration: 560,
      ease: 'Cubic.easeOut',
      onComplete: () => star.destroy(),
    });
  }
};

/** One drawing for every name the character data may use. */
const SKILL_EFFECTS: Record<SkillEffectName, SkillEffect> = {
  fire_slash: fireSlash,
  cross_slash: crossSlash,
  lightning_bolt: lightningBolt,
  star_burst: starBurst,
};

/** Draws a skill's own effect on top of the ordinary impact. Returns false when the skill has none. */
export function playSkillEffect(scene: Phaser.Scene, effect: string, options: SkillEffectOptions): boolean {
  if (!isSkillEffectName(effect)) return false;
  SKILL_EFFECTS[effect](scene, options);
  return true;
}
