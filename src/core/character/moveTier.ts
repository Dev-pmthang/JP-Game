import type { Skill } from '../schemas/character';

export type MoveTier = 'normal' | 'special' | 'ultimate';

/** Which of the three tiers a move belongs to: an ordinary move, a skill, or the ultimate. */
export function tierOf(skill: Pick<Skill, 'trigger'>): MoveTier {
  if (skill.trigger === 'ultimate') return 'ultimate';
  return skill.trigger === 'critical' ? 'special' : 'normal';
}
