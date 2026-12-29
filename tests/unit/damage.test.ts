import { describe, expect, it } from 'vitest';
import { comboMultiplier, nextCombo } from '../../src/core/combo/combo';
import { calculateDamage, rollCritical, type DamageInput } from '../../src/core/damage/DamageCalculator';
import { makeConfig } from './helpers/battleFixture';

const defaults = makeConfig().damage;
const LIMIT = 15_000;

function hit(overrides: Partial<DamageInput> = {}, config = defaults) {
  return calculateDamage(
    { remainingMs: LIMIT, limitMs: LIMIT, combo: 1, critical: false, skillMultiplier: 1, attackMultiplier: 1, ...overrides },
    config,
  );
}
const answeredAfter = (seconds: number) => LIMIT - seconds * 1000;

describe('damage formula', () => {
  it.each([
    ['1 second', { remainingMs: answeredAfter(1) }, 143],
    ['5 seconds', { remainingMs: answeredAfter(5) }, 117],
    ['10 seconds', { remainingMs: answeredAfter(10) }, 83],
    ['14 seconds', { remainingMs: answeredAfter(14) }, 57],
    ['1 second, third correct in a row', { remainingMs: answeredAfter(1), combo: 3 }, 172],
    ['1 second, third in a row, critical', { remainingMs: answeredAfter(1), combo: 3, critical: true }, 258],
  ])('matches the specification example: %s → %d', (_label, input, expected) => {
    expect(hit(input).damage).toBe(expected);
  });

  it('gives the maximum for an instant answer and the base for a last-moment one', () => {
    expect(hit({ remainingMs: LIMIT }).damage).toBe(150);
    expect(hit({ remainingMs: 0 }).damage).toBe(50);
  });

  it('treats out-of-range times as the nearest boundary', () => {
    expect(hit({ remainingMs: LIMIT * 3 }).damage).toBe(150);
    expect(hit({ remainingMs: -5000 }).damage).toBe(50);
    expect(hit({ remainingMs: 1000, limitMs: 0 }).damage).toBe(50);
  });

  it('never lets a slower answer out-damage a faster one', () => {
    for (const combo of [1, 2, 5, 20]) {
      for (const critical of [false, true]) {
        let previous = Infinity;
        for (let elapsed = 0; elapsed <= LIMIT; elapsed += 125) {
          const { damage } = hit({ remainingMs: LIMIT - elapsed, combo, critical });
          expect(damage).toBeLessThanOrEqual(previous);
          previous = damage;
        }
      }
    }
  });

  it('clamps the speed-based hit to the configured minimum and maximum', () => {
    const weak = makeConfig({ damage: { baseDamage: 5, speedBonus: 0, minDamage: 20, maxDamage: 150 } }).damage;
    expect(hit({}, weak)).toMatchObject({ damage: 20, speedHit: 20 });

    const strong = makeConfig({ damage: { baseDamage: 200, speedBonus: 100, minDamage: 20, maxDamage: 150 } }).damage;
    expect(hit({}, strong)).toMatchObject({ damage: 150, speedHit: 150 });
    expect(hit({ remainingMs: 0 }, strong).damage).toBe(150);
  });

  it('applies multipliers after the clamp, so combos and criticals exceed maxDamage', () => {
    expect(hit({ critical: true }).damage).toBe(225);
    expect(hit({ combo: 11, critical: true }).damage).toBe(450);
  });

  it('applies skill and attacker multipliers', () => {
    expect(hit({ skillMultiplier: 1.2 }).damage).toBe(180);
    expect(hit({ attackMultiplier: 0.95, remainingMs: answeredAfter(1) }).damage).toBe(136);
    expect(hit({ skillMultiplier: 0 }).damage).toBe(0);
  });

  it('always returns a non-negative integer, rounding once at the end', () => {
    for (let elapsed = 0; elapsed <= LIMIT; elapsed += 333) {
      for (const attackMultiplier of [0.33, 0.95, 1, 1.07]) {
        const { damage } = hit({ remainingMs: LIMIT - elapsed, combo: 4, attackMultiplier });
        expect(Number.isInteger(damage)).toBe(true);
        expect(damage).toBeGreaterThanOrEqual(0);
      }
    }
    // 116.666… × 1.1 = 128.33 → 128. Rounding the hit first (117 × 1.1 = 128.7) would give 129.
    expect(hit({ remainingMs: answeredAfter(5), combo: 2 }).damage).toBe(128);
    expect(hit({ attackMultiplier: -1 }).damage).toBe(0);
  });

  it('reports how the number was reached', () => {
    const result = hit({ remainingMs: answeredAfter(1), combo: 3, critical: true });
    expect(result.timeRatio).toBeCloseTo(14 / 15);
    expect(result.speedHit).toBeCloseTo(143.333, 2);
    expect(result.comboMultiplier).toBeCloseTo(1.2);
    expect(result.critical).toBe(true);
  });
});

describe('combo rules', () => {
  it('counts consecutive correct answers and resets on a miss', () => {
    expect(nextCombo(0, true)).toBe(1);
    expect(nextCombo(4, true)).toBe(5);
    expect(nextCombo(4, false)).toBe(0);
    expect(nextCombo(0, false)).toBe(0);
  });

  it('adds one step per consecutive correct answer after the first, up to the cap', () => {
    const multipliers = [0, 1, 2, 3, 6, 11, 12, 50].map((combo) => comboMultiplier(combo, defaults));
    expect(multipliers.map((value) => Number(value.toFixed(2)))).toEqual([1, 1, 1.1, 1.2, 1.5, 2, 2, 2]);
  });

  it('follows the configured step and cap', () => {
    const config = { comboStep: 0.25, comboMaxMultiplier: 1.5 };
    expect(comboMultiplier(2, config)).toBe(1.25);
    expect(comboMultiplier(3, config)).toBe(1.5);
    expect(comboMultiplier(9, config)).toBe(1.5);
    expect(comboMultiplier(9, { comboStep: 0, comboMaxMultiplier: 2 })).toBe(1);
  });
});

describe('critical-hit roll', () => {
  it('is critical exactly when the roll is below the chance', () => {
    expect(rollCritical(() => 0.0999, { criticalChance: 0.1 })).toBe(true);
    expect(rollCritical(() => 0.1, { criticalChance: 0.1 })).toBe(false);
    expect(rollCritical(() => 0.5, { criticalChance: 0.1 })).toBe(false);
  });

  it('never crits at chance 0 and always crits at chance 1', () => {
    expect(rollCritical(() => 0, { criticalChance: 0 })).toBe(false);
    expect(rollCritical(() => 0.999999, { criticalChance: 1 })).toBe(true);
  });

  it('uses exactly one value from the random source', () => {
    let calls = 0;
    rollCritical(() => (calls++, 0.5), { criticalChance: 0.1 });
    expect(calls).toBe(1);
  });

  it('rejects a chance outside 0–1 and a multiplier below 1 in configuration', () => {
    expect(() => makeConfig({ damage: { criticalChance: 1.2 } })).toThrow();
    expect(() => makeConfig({ damage: { criticalChance: -0.1 } })).toThrow();
    expect(() => makeConfig({ damage: { criticalMultiplier: 0.5 } })).toThrow();
  });
});
