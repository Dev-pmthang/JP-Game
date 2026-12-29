import type { HitInfo } from '../../core/battle/types';
import { MOVE_TIERS, tierOf, type MoveTier } from '../../core/character/moveTier';
import type { ClipName } from './engine/paper.js';

/** 0 ordinary blow, 1 skill, 2 ultimate, 3 finisher. */
export type TierIndex = 0 | 1 | 2 | 3;
/** 0 is the fighter on the left, 1 the one on the right. */
export type Seat = 0 | 1;

/** How one blow is staged. Times are in seconds. */
export interface StageMove {
  attacker: Seat;
  tier: TierIndex;
  /** The cut-in before the clip starts. Ordinary blows and skills have none. */
  lead: number;
  /** When the blow lands, counted from the start of the clip. */
  at: number;
  /** How long the stage belongs to this move. */
  showMs: number;
  /** When the battle may go on. Never later than `showMs`. */
  doneMs: number;
}

/** The clip each tier plays. */
export const CLIP_OF_TIER: Record<TierIndex, ClipName> = { 0: 'Attack', 1: 'Attack2', 2: 'Critical', 3: 'Finish' };

const LEAD = 1.1;
const SHOW_MS: Record<TierIndex, number> = { 0: 1700, 1: 1900, 2: 3100, 3: 4300 };
/** An ordinary blow and a skill let the battle go on while the fighter walks home; the big moves are watched to the end. */
const DONE_MS: Record<TierIndex, number> = { 0: 1150, 1: 1500, 2: 3000, 3: 4300 };
/** With reduced motion there is no cut-in, and nothing above the ultimate's clip. */
const CALM_SHOW_MS = [1700, 1900, 2200] as const;
const CALM_DONE_MS = [1150, 1500, 2000] as const;

export function tierIndex(tier: MoveTier): TierIndex {
  return MOVE_TIERS.indexOf(tier) as TierIndex;
}

/**
 * Turns a blow the battle has decided into its staging. The tier comes from
 * the skill alone, so the stage shows what the battle says and adds nothing.
 * `calm` is reduced motion: big moves are played as their plain clip.
 */
export function stageMove(hit: Pick<HitInfo, 'attacker' | 'skill'>, calm: boolean): StageMove {
  const attacker: Seat = hit.attacker === 'left' ? 0 : 1;
  const wanted = hit.skill ? tierIndex(tierOf(hit.skill)) : 0;
  if (calm) {
    const tier = Math.min(wanted, 2) as 0 | 1 | 2;
    return { attacker, tier, lead: 0, at: 0.565, showMs: CALM_SHOW_MS[tier], doneMs: CALM_DONE_MS[tier] };
  }
  return {
    attacker,
    tier: wanted,
    lead: wanted > 1 ? LEAD : 0,
    at: wanted > 2 ? 1.3 : 0.565,
    showMs: SHOW_MS[wanted],
    doneMs: DONE_MS[wanted],
  };
}
