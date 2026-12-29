/**
 * The drawings a skill can ask for by name in the character data (`effect`).
 * The stage has one drawing for each name. A skill with another name, or none,
 * still lands with the ordinary impact in its element's colour.
 */
export const SKILL_EFFECT_NAMES = ['fire_slash', 'cross_slash', 'lightning_bolt', 'star_burst'] as const;
export type SkillEffectName = (typeof SKILL_EFFECT_NAMES)[number];

export function isSkillEffectName(name: string): name is SkillEffectName {
  return (SKILL_EFFECT_NAMES as readonly string[]).includes(name);
}