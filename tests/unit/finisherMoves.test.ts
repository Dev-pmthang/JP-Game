import { describe, expect, it } from 'vitest';
import type { HitInfo } from '../../src/core/battle/types';
import { MOVE_TIERS, tierOf } from '../../src/core/character/moveTier';
import { calculateDamage } from '../../src/core/damage/DamageCalculator';
import { SkillSchema, type Skill } from '../../src/core/schemas/character';
import { GameConfigSchema } from '../../src/core/schemas/config';
import { CORRECT, makeBattle, SLASH, WRONG, type BattleFixture } from './helpers/battleFixture';

const BASIC: Skill = { ...SLASH, id: 'basic' };
const SKILL: Skill = { id: 'skill', name: 'Skill', element: 'ice', effect: '', damageMultiplier: 1.15, trigger: 'critical' };
const ULTI: Skill = { id: 'ulti', name: 'Ulti', element: 'ice', effect: '', damageMultiplier: 1.4, trigger: 'ultimate' };
// A multiplier that would show at once if a finisher ever scaled damage.
const FINISHER: Skill = { id: 'finisher', name: 'Finisher', element: 'ice', effect: '', damageMultiplier: 9, trigger: 'finisher' };
const KIT = [BASIC, SKILL, ULTI, FINISHER];

const hits = (fixture: BattleFixture): HitInfo[] =>
  fixture.events.flatMap((event) => (event.type === 'answerResolved' ? [event.resolution.hit] : []));

describe('the finisher', () => {
  it('is the fourth tier of moves', () => {
    expect(MOVE_TIERS).toEqual(['normal', 'special', 'ultimate', 'finisher']);
    expect(tierOf(FINISHER)).toBe('finisher');
    expect(SkillSchema.parse({ id: 'x', name: 'X', element: 'slash', trigger: 'finisher' }).trigger).toBe('finisher');
  });

  it('names the blow that knocks the opponent out, and only that blow', () => {
    const fixture = makeBattle({ config: { battle: { enemyHP: 250 } }, left: { skills: KIT } });
    fixture.toFirstQuestion();
    for (let round = 0; round < 8 && !fixture.battle.getSnapshot().result; round += 1) {
      fixture.answerAfter(1000, CORRECT);
      fixture.toNextQuestion();
    }
    const blows = hits(fixture);
    expect(blows.length).toBeGreaterThan(1);
    expect(blows.slice(0, -1).map((hit) => [hit.skill?.id, hit.ko])).toEqual(blows.slice(0, -1).map(() => ['basic', false]));
    expect(blows.at(-1)).toMatchObject({ ko: true, targetHp: 0 });
    expect(blows.at(-1)?.skill?.id).toBe('finisher');
    expect(fixture.battle.getSnapshot().result).toMatchObject({ winner: 'left', reason: 'ko' });
  });

  it('does not change the damage: the blow deals what the move that earned it deals', () => {
    const fixture = makeBattle({ config: { battle: { enemyHP: 10 } }, left: { skills: KIT } });
    fixture.toFirstQuestion();
    fixture.answerAfter(1000, CORRECT);
    const limitMs = fixture.config.battle.questionTimeout * 1000;
    const earned = calculateDamage(
      { remainingMs: limitMs - 1000, limitMs, combo: 1, critical: false, skillMultiplier: BASIC.damageMultiplier, attackMultiplier: 1 },
      fixture.config.damage,
    );
    expect(hits(fixture)[0]).toMatchObject({ damage: earned.damage, hpLost: 10, critical: false, ko: true });
    expect(hits(fixture)[0]?.skill?.id).toBe('finisher');
  });

  it('belongs to the opponent when a mistake costs the last of the player\'s HP', () => {
    const fixture = makeBattle({ config: { battle: { playerHP: 25 } }, left: { skills: KIT }, right: { skills: [BASIC, { ...FINISHER, id: 'their-finisher' }] } });
    fixture.toFirstQuestion();
    fixture.answerAfter(1000, WRONG);
    expect(hits(fixture)[0]).toMatchObject({ kind: 'penalty', attacker: 'right', target: 'left', ko: true, damage: fixture.config.damage.wrongAnswerPenalty });
    expect(hits(fixture)[0]?.skill?.id).toBe('their-finisher');
  });

  it('leaves a fighter without one as it was: the knockout keeps the move that dealt it', () => {
    const fixture = makeBattle({ config: { battle: { enemyHP: 10 } }, left: { skills: [BASIC, SKILL] } });
    fixture.toFirstQuestion();
    fixture.answerAfter(1000, CORRECT);
    expect(hits(fixture)[0]).toMatchObject({ ko: true });
    expect(hits(fixture)[0]?.skill?.id).toBe('basic');
  });
});

describe('the wait for a staged move', () => {
  const shipped = { damage: { criticalChance: 0, specialEvery: 3, ultimateEvery: 5 } };
  const waitAfterAnswer = (fixture: BattleFixture, right: boolean): number => {
    fixture.answerAfter(1000, right ? CORRECT : WRONG);
    expect(fixture.battle.getSnapshot().state).toBe('attackAnimation');
    return fixture.battle.getSnapshot().stateRemainingMs;
  };

  it('has a default, so configurations saved before it existed still load', () => {
    expect(GameConfigSchema.parse({ battle: { attackAnimationDuration: 0.9 } }).battle.stagedMoveDuration).toBe(4.5);
  });

  it('is short for an ordinary blow and long for a skill, an ultimate or a finisher', () => {
    const fixture = makeBattle({ config: { ...shipped, battle: { enemyHP: 100_000 } }, left: { skills: KIT } });
    fixture.toFirstQuestion();
    const waits: number[] = [];
    for (let answer = 0; answer < 5; answer += 1) {
      waits.push(waitAfterAnswer(fixture, true));
      fixture.toNextQuestion();
    }
    const ordinary = fixture.config.battle.attackAnimationDuration * 1000;
    const staged = fixture.config.battle.stagedMoveDuration * 1000;
    expect(staged).toBeGreaterThan(ordinary);
    expect(waits).toEqual([ordinary, ordinary, staged, ordinary, staged]);

    const knockout = makeBattle({ config: { battle: { enemyHP: 10 } }, left: { skills: KIT } });
    knockout.toFirstQuestion();
    expect(waitAfterAnswer(knockout, true)).toBe(staged);
  });

  it('is not shortened by the speed of the battle, unlike the wait for an ordinary blow', () => {
    const fixture = makeBattle({ config: { ...shipped, game: { battleSpeed: 2 }, battle: { enemyHP: 100_000 } }, left: { skills: KIT } });
    fixture.toFirstQuestion();
    const ordinary = waitAfterAnswer(fixture, true);
    fixture.toNextQuestion();
    waitAfterAnswer(fixture, true);
    fixture.toNextQuestion();
    const staged = waitAfterAnswer(fixture, true);
    expect(ordinary).toBe((fixture.config.battle.attackAnimationDuration * 1000) / 2);
    expect(staged).toBe(fixture.config.battle.stagedMoveDuration * 1000);
  });

  it('still ends when the stage never reports back', () => {
    const fixture = makeBattle({ config: { battle: { enemyHP: 10 } }, left: { skills: KIT } });
    fixture.toFirstQuestion();
    fixture.answerAfter(1000, CORRECT);
    fixture.battle.update(fixture.config.battle.stagedMoveDuration * 1000 + 1);
    expect(fixture.battle.getSnapshot().result).toMatchObject({ winner: 'left', reason: 'ko' });
  });
});
