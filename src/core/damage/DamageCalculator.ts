import { comboMultiplier } from '../combo/combo';
import type { DamageConfig } from '../schemas/config';
import { clamp, type Rng } from '../util/rng';

export interface DamageInput {
  /** Time left on the question clock when the answer arrived. */
  remainingMs: number;
  /** Total time allowed for the question. */
  limitMs: number;
  /** Consecutive correct answers including this one (1 = no combo yet). */
  combo: number;
  critical: boolean;
  skillMultiplier: number;
  attackMultiplier: number;
}

export interface DamageResult {
  /** Final damage: a non-negative integer. */
  damage: number;
  critical: boolean;
  /** 1 = answered instantly, 0 = answered at the last moment. */
  timeRatio: number;
  /** The speed-based hit after clamping, before any multiplier. */
  speedHit: number;
  comboMultiplier: number;
}

/**
 * The random part of the critical-hit rule: one roll per correct answer; the
 * roll succeeds when it is below `criticalChance` (0–1, from configuration).
 * A chance of 0 never crits and a chance of 1 always does. Characters do not
 * change the chance. The battle adds the guaranteed part: every
 * `specialEvery`-th correct answer in a row is critical whatever the roll.
 * The random source is always passed in, never `Math.random`.
 */
export function rollCritical(rng: Rng, config: Pick<DamageConfig, 'criticalChance'>): boolean {
  return rng() < config.criticalChance;
}

/**
 * The only place attack damage is computed.
 *
 *   speedDamage   = baseDamage + speedBonus × remainingTime / timeLimit
 *   clampedDamage = clamp(speedDamage, minDamage, maxDamage)
 *   finalDamage   = round(clampedDamage × combo × critical × skill × attacker)
 *
 * minDamage and maxDamage bound the speed-based hit only; the multipliers apply
 * afterwards so a critical hit or a combo always shows in the number.
 * Rounding happens once, at the very end (half rounds up).
 */
export function calculateDamage(input: DamageInput, config: DamageConfig): DamageResult {
  const timeRatio = input.limitMs > 0 ? clamp(input.remainingMs / input.limitMs, 0, 1) : 0;
  const speedHit = clamp(config.baseDamage + config.speedBonus * timeRatio, config.minDamage, config.maxDamage);
  const combo = comboMultiplier(input.combo, config);
  const critical = input.critical ? config.criticalMultiplier : 1;
  const raw = speedHit * combo * critical * input.skillMultiplier * input.attackMultiplier;
  return {
    damage: Math.max(0, Math.round(raw)),
    critical: input.critical,
    timeRatio,
    speedHit,
    comboMultiplier: combo,
  };
}
