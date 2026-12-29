import type { Skill } from '../schemas/character';

export const MOVE_TIERS = ['normal', 'special', 'ultimate', 'finisher'] as const;
export type MoveTier = (typeof MOVE_TIERS)[number];

/** Which of the four tiers a move belongs to: an ordinary move, a skill, the ultimate, or the finisher. */
export function tierOf(skill: Pick<Skill, 'trigger'>): MoveTier {
  if (skill.trigger === 'finisher') return 'finisher';
  if (skill.trigger === 'ultimate') return 'ultimate';
  return skill.trigger === 'critical' ? 'special' : 'normal';
}
