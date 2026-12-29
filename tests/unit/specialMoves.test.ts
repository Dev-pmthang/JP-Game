import { describe, expect, it } from 'vitest';
import { planSpriteSheet, clampClip } from '../../src/core/character/spriteClips';
import { isSkillEffectName } from '../../src/core/character/skillEffects';
import { calculateDamage } from '../../src/core/damage/DamageCalculator';
import type { HitInfo } from '../../src/core/battle/types';
import { CharacterVisualSchema, type Skill } from '../../src/core/schemas/character';
import { GameConfigSchema } from '../../src/core/schemas/config';
import { CORRECT, makeBattle, makeQuestions, SLASH, WRONG, type BattleFixture } from './helpers/battleFixture';

const FINISHER: Skill = { id: 'finisher', name: 'Finisher', element: 'fire', effect: 'cross_slash', damageMultiplier: 1.2, trigger: 'critical' };

/** Random criticals off, a special every third correct answer: the shipped rule. */
const shipped = { damage: { criticalChance: 0, specialEvery: 3 } };

function attacks(fixture: BattleFixture, side: 'left' | 'right' = 'left'): HitInfo[] {
  return fixture.events.flatMap((event) =>
    event.type === 'answerResolved' && event.resolution.hit.kind === 'attack' && event.resolution.hit.attacker === side
      ? [event.resolution.hit]
      : [],
  );
}

/** Plays the given answers from the left side, one per question. */
function play(fixture: BattleFixture, answers: readonly ('right' | 'wrong')[]): void {
  fixture.toFirstQuestion();
  for (const answer of answers) {
    fixture.answerAfter(1000, answer === 'right' ? CORRECT : WRONG);
    fixture.toNextQuestion();
  }
}

describe('the special move', () => {
  it('comes on the third, sixth and ninth correct answer in a row, as a critical hit with the special skill', () => {
    const fixture = makeBattle({
      config: { ...shipped, battle: { enemyHP: 100_000 } },
      questions: makeQuestions(10),
      left: { skills: [SLASH, FINISHER] },
    });
    play(fixture, Array.from({ length: 9 }, () => 'right' as const));

    const hits = attacks(fixture);
    expect(hits.map((hit) => hit.combo)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(hits.map((hit) => hit.critical)).toEqual([false, false, true, false, false, true, false, false, true]);
    expect(hits.map((hit) => hit.skill?.id)).toEqual(
      ['slash', 'slash', 'finisher', 'slash', 'slash', 'finisher', 'slash', 'slash', 'finisher'],
    );
  });

  it('deals exactly what the damage formula gives for a critical hit with that skill', () => {
    const fixture = makeBattle({ config: shipped, left: { skills: [SLASH, FINISHER], attackMultiplier: 0.9 } });
    play(fixture, ['right', 'right', 'right']);

    const limitMs = fixture.config.battle.questionTimeout * 1000;
    const expected = calculateDamage(
      { remainingMs: limitMs - 1000, limitMs, combo: 3, critical: true, skillMultiplier: 1.2, attackMultiplier: 0.9 },
      fixture.config.damage,
    );
    const third = attacks(fixture)[2];
    expect(third?.damage).toBe(expected.damage);
    expect(third?.damage).toBeGreaterThan(attacks(fixture)[1]?.damage ?? Infinity);
  });

  it('starts counting again after a wrong answer or a timeout', () => {
    const fixture = makeBattle({ config: shipped, questions: makeQuestions(10), left: { skills: [SLASH, FINISHER] } });
    play(fixture, ['right', 'right', 'wrong', 'right', 'right']);
    expect(attacks(fixture).map((hit) => hit.critical)).toEqual([false, false, false, false]);

    // A timeout: nobody answers until the question clock runs out.
    fixture.battle.update(fixture.config.battle.questionTimeout * 1000 + 1);
    fixture.toNextQuestion();
    expect(fixture.battle.getSnapshot().sides.left.combo).toBe(0);

    for (let index = 0; index < 3; index += 1) {
      fixture.answerAfter(1000, CORRECT);
      fixture.toNextQuestion();
    }
    expect(attacks(fixture).map((hit) => hit.critical)).toEqual([false, false, false, false, false, false, true]);
  });

  it('is counted for each fighter separately when both answer', () => {
    const fixture = makeBattle({
      config: shipped,
      bothAnswer: true,
      left: { skills: [SLASH, FINISHER] },
      right: { skills: [SLASH, FINISHER] },
    });
    fixture.toFirstQuestion();
    // The right-hand fighter misses the second question; the left-hand one never misses.
    for (const rightAnswer of [CORRECT, WRONG, CORRECT, CORRECT]) {
      fixture.battle.update(1000);
      fixture.battle.submitAnswer('left', CORRECT);
      fixture.battle.submitAnswer('right', rightAnswer);
      fixture.toNextQuestion();
    }
    expect(attacks(fixture, 'left').map((hit) => hit.critical)).toEqual([false, false, true, false]);
    expect(attacks(fixture, 'right').map((hit) => hit.critical)).toEqual([false, false, false]);
  });

  it('uses the ordinary skill for a fighter that has no special one, still as a critical hit', () => {
    const fixture = makeBattle({ config: shipped });
    play(fixture, ['right', 'right', 'right']);
    const third = attacks(fixture)[2];
    expect(third?.critical).toBe(true);
    expect(third?.skill?.id).toBe('slash');
  });

  it('can be switched off, leaving only random critical hits', () => {
    const never = makeBattle({ config: { damage: { criticalChance: 0, specialEvery: 0 } }, left: { skills: [SLASH, FINISHER] } });
    play(never, ['right', 'right', 'right', 'right']);
    expect(attacks(never).map((hit) => hit.critical)).toEqual([false, false, false, false]);

    // With a chance set, a lucky roll is critical on any answer and also uses the special skill.
    const lucky = makeBattle({
      config: { damage: { criticalChance: 0.1, specialEvery: 0 } },
      criticalRolls: [0.05],
      left: { skills: [SLASH, FINISHER] },
    });
    play(lucky, ['right', 'right']);
    expect(attacks(lucky).map((hit) => hit.skill?.id)).toEqual(['finisher', 'slash']);
  });

  it('tells the screen how long a streak has to be', () => {
    expect(makeBattle({ config: shipped }).battle.getSnapshot().specialEvery).toBe(3);
    expect(makeBattle().battle.getSnapshot().specialEvery).toBe(0);
  });

  it('is every third answer, with no random critical hits, unless the configuration says otherwise', () => {
    const { damage } = GameConfigSchema.parse({});
    expect(damage.specialEvery).toBe(3);
    expect(damage.criticalChance).toBe(0);
    expect(() => GameConfigSchema.parse({ damage: { specialEvery: -1 } })).toThrow();
    expect(() => GameConfigSchema.parse({ damage: { specialEvery: 2.5 } })).toThrow();
  });
});

describe('skill effect names', () => {
  it('recognises the drawings the stage has and nothing else', () => {
    expect(isSkillEffectName('cross_slash')).toBe(true);
    expect(isSkillEffectName('star_burst')).toBe(true);
    expect(isSkillEffectName('')).toBe(false);
    expect(isSkillEffectName('toString')).toBe(false);
  });
});

describe('sprite sheet artwork', () => {
  const palette = { primary: '#e11d48', secondary: '#1e1b4b', glow: '#fb7185' };
  const visual = (overrides: object) => CharacterVisualSchema.parse({ palette, ...overrides });

  it('is not used by a fighter drawn by code', () => {
    expect(planSpriteSheet(visual({}))).toBeNull();
  });

  it('is not used when the sheet, the frame size or the ready pose is missing', () => {
    const complete = { type: 'spritesheet', sheet: 'art/a.png', frameWidth: 96, frameHeight: 128, animations: { idle: { frames: [0, 0] } } };
    expect(planSpriteSheet(visual(complete))).not.toBeNull();
    for (const missing of ['sheet', 'frameWidth', 'frameHeight', 'animations'] as const) {
      const partial = Object.fromEntries(Object.entries(complete).filter(([key]) => key !== missing));
      expect(planSpriteSheet(visual(partial)), missing).toBeNull();
    }
    expect(planSpriteSheet(visual({ ...complete, animations: { attack: { frames: [1, 1] } } }))).toBeNull();
    // Atlas artwork is not supported yet.
    expect(planSpriteSheet(visual({ ...complete, type: 'atlas' }))).toBeNull();
  });

  it('plays a whole battle from three frames: ready, striking and struck', () => {
    const plan = planSpriteSheet(
      visual({
        type: 'spritesheet',
        sheet: 'art/a.png',
        frameWidth: 96,
        frameHeight: 128,
        animations: { idle: { frames: [0, 0] }, attack: { frames: [1, 1] }, hit: { frames: [2, 2] } },
      }),
    );
    expect(plan?.clips.idle).toMatchObject({ start: 0, end: 0, repeat: -1 });
    expect(plan?.clips.attack).toMatchObject({ start: 1, end: 1, repeat: 0 });
    // The special move borrows the attack, defeat borrows the struck pose, victory the ready pose.
    expect(plan?.clips.skill).toMatchObject({ start: 1, end: 1, repeat: 0 });
    expect(plan?.clips.defeat).toMatchObject({ start: 2, end: 2, repeat: 0 });
    expect(plan?.clips.victory).toMatchObject({ start: 0, end: 0, repeat: 0 });
    expect([...(plan?.supplied ?? [])].sort()).toEqual(['attack', 'hit', 'idle']);
  });

  it('uses every clip the artwork supplies, at its own speed', () => {
    const plan = planSpriteSheet(
      visual({
        type: 'spritesheet',
        sheet: 'art/a.png',
        frameWidth: 96,
        frameHeight: 128,
        animations: {
          idle: { frames: [0, 3], frameRate: 6 },
          attack: { frames: [4, 7], frameRate: 14 },
          skill: { frames: [8, 13], frameRate: 16 },
          hit: { frames: [14, 15] },
          victory: { frames: [16, 19] },
          // Written backwards by mistake: still a valid range.
          defeat: { frames: [23, 20] },
        },
      }),
    );
    expect(plan?.clips.skill).toEqual({ start: 8, end: 13, frameRate: 16, repeat: 0 });
    expect(plan?.clips.idle).toEqual({ start: 0, end: 3, frameRate: 6, repeat: -1 });
    expect(plan?.clips.victory.repeat).toBe(-1);
    expect(plan?.clips.defeat).toMatchObject({ start: 20, end: 23 });
    expect(plan?.supplied.size).toBe(6);
  });

  it('never asks a sheet for a frame it does not hold', () => {
    const clip = { start: 4, end: 9, frameRate: 10, repeat: 0 };
    expect(clampClip(clip, 6)).toMatchObject({ start: 4, end: 5 });
    expect(clampClip(clip, 3)).toMatchObject({ start: 2, end: 2 });
    expect(clampClip(clip, 0)).toMatchObject({ start: 0, end: 0 });
    expect(clampClip(clip, 20)).toEqual(clip);
  });
});