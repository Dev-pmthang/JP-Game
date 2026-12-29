import type { DamageConfig } from '../schemas/config';

/**
 * Combo rules.
 *
 * - A combo is the number of consecutive correct answers by one side in one battle.
 * - A wrong answer breaks it. A timeout breaks it too.
 * - It is not affected by pausing or by any other state change, and every
 *   battle starts at zero.
 * - The first correct answer deals normal damage. Each further consecutive
 *   correct answer adds `comboStep` to the multiplier, up to `comboMaxMultiplier`.
 */
export function nextCombo(current: number, correct: boolean): number {
  return correct ? current + 1 : 0;
}

/** Damage multiplier for a hit that brings the combo to `combo` (1 = first correct answer). */
export function comboMultiplier(combo: number, config: Pick<DamageConfig, 'comboStep' | 'comboMaxMultiplier'>): number {
  const steps = Math.max(0, Math.floor(combo) - 1);
  return Math.min(1 + config.comboStep * steps, config.comboMaxMultiplier);
}
