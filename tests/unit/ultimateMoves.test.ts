import { describe, expect, it } from 'vitest';
import { pickSkill } from '../../src/core/battle/BattleManager';
import type { HitInfo } from '../../src/core/battle/types';
import { tierOf } from '../../src/core/character/moveTier';
import { calculateDamage } from '../../src/core/damage/DamageCalculator';
import type { Skill } from '../../src/core/schemas/character';
import { GameConfigSchema } from '../../src/core/schemas/config';
import { CORRECT, makeBattle, makeQuestions, SLASH, WRONG, type BattleFixture } from './helpers/battleFixture';

const SKILL: Skill = { id: 'skill', name: 'Skill', element: 'ice', effect: '', damageMultiplier: 1.15, trigger: 'critical' };
const ULTI: Skill = { id: 'ulti', name: 'Ulti', element: 'ice', effect: '', damageMultiplier: 1.4, trigger: 'ultimate' };
const BASIC: Skill = { ...SLASH, id: 'basic' };
const KIT = [BASIC, SKILL, ULTI];

/** The shipped rule: a skill every third answer of a streak, the ultimate every fifth, no random critical hits. */
const shipped = { damage: { criticalChance: 0, specialEvery: 3, ultimateEvery: 5 } };

function attacks(fixture: BattleFixture, side: 'left' | 'right' = 'left'): HitInfo[] {
  return fixture.events.flatMap((event) =>
    event.type === 'answerResolved' && event.resolution.hit.kind === 'attack' && event.resolution.hit.attacker === side
      ? [event.resolution.hit]
      : [],
  );
}

function play(fixture: BattleFixture, answers: readonly boolean[]): void {
  fixture.toFirstQuestion();
  for (const right of answers) {
    fixture.answerAfter(1000, right ? CORRECT : WRONG);
    fixture.toNextQuestion();
  }
}

describe('the ultimate move', () => {
  it('comes on every fifth correct answer in a row and takes the place of the skill when both fall together', () => {
    const fixture = makeBattle({
      config: { ...shipped, battle: { enemyHP: 1_000_000 } },
      questions: makeQuestions(16),
      left: { skills: KIT },
    });
    play(fixture, Array.from({ length: 15 }, () => true));

    expect(attacks(fixture).map((hit) => hit.skill?.id)).toEqual([
      'basic', 'basic', 'skill', 'basic', 'ulti',
      'skill', 'basic', 'basic', 'skill', 'ulti',
      'basic', 'skill', 'basic', 'basic', 'ulti',
    ]);
    // Skills and ultimates are critical hits; ordinary moves are not.
    expect(attacks(fixture).map((hit) => hit.critical)).toEqual(attacks(fixture).map((hit) => hit.skill?.id !== 'basic'));
    expect(fixture.battle.getSnapshot().sides.left.stats.criticals).toBe(7);
  });

  it('deals exactly what the damage formula gives for a critical hit with the ultimate skill', () => {
    const fixture = makeBattle({ config: { ...shipped, battle: { enemyHP: 100_000 } }, left: { skills: KIT, attackMultiplier: 0.95 } });
    play(fixture, [true, true, true, true, true]);
    const limitMs = fixture.config.battle.questionTimeout * 1000;
    const expected = calculateDamage(
      { remainingMs: limitMs - 1000, limitMs, combo: 5, critical: true, skillMultiplier: 1.4, attackMultiplier: 0.95 },
      fixture.config.damage,
    );
    expect(attacks(fixture)[4]?.damage).toBe(expected.damage);
  });

  it('starts counting again after a mistake', () => {
    const fixture = makeBattle({ config: { ...shipped, battle: { enemyHP: 100_000 } }, questions: makeQuestions(12), left: { skills: KIT } });
    play(fixture, [true, true, true, true, false, true, true, true, true, true]);
    expect(attacks(fixture).map((hit) => hit.skill?.id)).toEqual(['basic', 'basic', 'skill', 'basic', 'basic', 'basic', 'skill', 'basic', 'ulti']);
  });

  it('does not exist for a fighter without an ultimate skill: the fifth answer is an ordinary one', () => {
    const fixture = makeBattle({ config: { ...shipped, battle: { enemyHP: 100_000 } }, left: { skills: [BASIC, SKILL] } });
    play(fixture, [true, true, true, true, true, true]);
    expect(attacks(fixture).map((hit) => hit.skill?.id)).toEqual(['basic', 'basic', 'skill', 'basic', 'basic', 'skill']);
    expect(attacks(fixture)[4]?.critical).toBe(false);
    expect(fixture.battle.getSnapshot().sides.left.ultimateEvery).toBe(0);
  });

  it('can be switched off, and is reported to the screen for each fighter separately', () => {
    const off = makeBattle({ config: { damage: { criticalChance: 0, specialEvery: 3, ultimateEvery: 0 }, battle: { enemyHP: 100_000 } }, left: { skills: KIT } });
    play(off, [true, true, true, true, true]);
    expect(attacks(off).map((hit) => hit.skill?.id)).toEqual(['basic', 'basic', 'skill', 'basic', 'basic']);

    const mixed = makeBattle({ config: shipped, left: { skills: KIT }, right: { skills: [BASIC] } });
    expect(mixed.battle.getSnapshot().sides.left.ultimateEvery).toBe(5);
    expect(mixed.battle.getSnapshot().sides.right.ultimateEvery).toBe(0);
  });

  it('is every fifth answer unless the configuration says otherwise', () => {
    expect(GameConfigSchema.parse({}).damage.ultimateEvery).toBe(5);
    expect(() => GameConfigSchema.parse({ damage: { ultimateEvery: -1 } })).toThrow();
  });

  it('is chosen before the skill, and only when asked for', () => {
    expect(pickSkill(KIT, true, 5, true)?.id).toBe('ulti');
    expect(pickSkill(KIT, true, 3)?.id).toBe('skill');
    expect(pickSkill(KIT, false, 1)?.id).toBe('basic');
    expect(pickSkill([BASIC, SKILL], true, 5, true)?.id).toBe('skill');
    expect(tierOf(ULTI)).toBe('ultimate');
    expect(tierOf(SKILL)).toBe('special');
    expect(tierOf(BASIC)).toBe('normal');
  });
});
