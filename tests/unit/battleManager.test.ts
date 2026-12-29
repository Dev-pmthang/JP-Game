import { describe, expect, it } from 'vitest';
import { BattleManager, pickSkill } from '../../src/core/battle/BattleManager';
import type { BattleEvent } from '../../src/core/battle/types';
import { QuizManager } from '../../src/core/quiz/QuizManager';
import type { Skill } from '../../src/core/schemas/character';
import type { AnswerId } from '../../src/core/schemas/question';
import { summarize } from '../../src/core/stats/summary';
import { createRng } from '../../src/core/util/rng';
import { CORRECT, makeBattle, makeConfig, makeQuestions, SLASH, WRONG } from './helpers/battleFixture';

const stateChanges = (events: BattleEvent[]) =>
  events.flatMap((event) => (event.type === 'stateChanged' ? [`${event.from}→${event.to}`] : []));
const resolutions = (events: BattleEvent[]) =>
  events.flatMap((event) => (event.type === 'answerResolved' ? [event.resolution] : []));

describe('starting a battle', () => {
  it('waits in idle, then prepares, then presents the first question', () => {
    const { battle, events, config } = makeBattle();
    expect(battle.getSnapshot()).toMatchObject({ state: 'idle', round: 0, question: null, battleRemainingMs: 180_000 });

    expect(battle.start()).toEqual({ ok: true, value: undefined });
    expect(battle.getSnapshot().state).toBe('preparing');

    battle.update(config.battle.introDuration * 1000 - 1);
    expect(battle.getSnapshot().state).toBe('preparing');
    battle.update(1);

    const snapshot = battle.getSnapshot();
    expect(snapshot).toMatchObject({ state: 'questionActive', round: 1, questionLimitMs: 15_000, questionRemainingMs: 15_000 });
    expect(snapshot.question?.question.id).toBeDefined();
    expect(events.map((event) => event.type)).toEqual(['stateChanged', 'battleStarted', 'stateChanged', 'questionPresented']);
  });

  it('cannot be started twice', () => {
    const { battle } = makeBattle();
    battle.start();
    expect(battle.start()).toEqual({ ok: false, reason: 'invalid_state' });
  });

  it('does nothing with time until it is started', () => {
    const { battle } = makeBattle();
    battle.update(60_000);
    expect(battle.getSnapshot()).toMatchObject({ state: 'idle', round: 0 });
  });

  it('gives each side its full HP and no combo', () => {
    const { battle } = makeBattle({ config: { battle: { playerHP: 800, enemyHP: 1200 } } });
    const { left, right } = battle.getSnapshot().sides;
    expect(left).toMatchObject({ hp: 800, maxHp: 800, combo: 0, answers: true });
    expect(right).toMatchObject({ hp: 1200, maxHp: 1200, combo: 0, answers: false });
  });

  it('refuses a setup with nobody answering or with no HP', () => {
    const quiz = () => new QuizManager(makeQuestions(2), { rng: createRng(1), shuffleAnswers: false, defaultTimeLimitSec: 15 });
    const side = (maxHp: number, answers: boolean) => ({
      characterId: 'x',
      maxHp,
      attackMultiplier: 1,
      skills: [SLASH],
      controller: 'human' as const,
      answers,
    });
    const build = (leftHp: number, leftAnswers: boolean) =>
      new BattleManager({
        config: makeConfig(),
        quiz: quiz(),
        rng: () => 0.5,
        combatants: { left: side(leftHp, leftAnswers), right: side(100, false) },
      });
    expect(() => build(100, false)).toThrow('at least one side that answers');
    expect(() => build(0, true)).toThrow('positive maximum HP');
  });
});

describe('answering', () => {
  it('turns a correct answer into an attack on the opponent', () => {
    const fixture = makeBattle();
    fixture.toFirstQuestion();
    fixture.battle.update(1000);
    const result = fixture.battle.submitAnswer('left', CORRECT);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value).toMatchObject({
      round: 1,
      side: 'left',
      outcome: 'correct',
      chosenAnswerId: 'A',
      correctAnswerId: 'A',
      responseMs: 1000,
      hit: { kind: 'attack', attacker: 'left', target: 'right', damage: 143, hpLost: 143, critical: false, combo: 1, targetHpBefore: 1000, targetHp: 857, ko: false },
    });
    const snapshot = fixture.battle.getSnapshot();
    expect(snapshot.sides.right.hp).toBe(857);
    expect(snapshot.sides.left.hp).toBe(1000);
    expect(snapshot.state).toBe('attackAnimation');
    expect(stateChanges(fixture.events).slice(-2)).toEqual(['questionActive→answerResolving', 'answerResolving→attackAnimation']);
  });

  it('deals more damage for a faster correct answer', () => {
    const damageAfter = (ms: number) => {
      const fixture = makeBattle();
      fixture.toFirstQuestion();
      fixture.answerAfter(ms, CORRECT);
      return 1000 - fixture.battle.getSnapshot().sides.right.hp;
    };
    expect([0, 1000, 5000, 14_000].map(damageAfter)).toEqual([150, 143, 117, 57]);
  });

  it('turns an incorrect answer into a penalty on the one who answered', () => {
    const fixture = makeBattle();
    fixture.toFirstQuestion();
    fixture.answerAfter(2000, WRONG);

    const [resolution] = resolutions(fixture.events);
    expect(resolution).toMatchObject({
      outcome: 'incorrect',
      chosenAnswerId: 'B',
      correctAnswerId: 'A',
      hit: { kind: 'penalty', attacker: 'right', target: 'left', damage: 30, hpLost: 30, critical: false, combo: 0, targetHp: 970 },
    });
    const { left, right } = fixture.battle.getSnapshot().sides;
    expect([left.hp, right.hp]).toEqual([970, 1000]);
    expect(left.stats).toMatchObject({ correct: 0, incorrect: 1, damageTaken: 30, damageDealt: 0 });
    expect(right.stats.damageDealt).toBe(0); // a penalty is not an earned attack
  });

  it('resolves exactly one answer per question and rejects the rest', () => {
    const fixture = makeBattle();
    fixture.toFirstQuestion();
    fixture.battle.update(1000);

    expect(fixture.battle.submitAnswer('left', CORRECT).ok).toBe(true);
    expect(fixture.battle.submitAnswer('left', CORRECT)).toEqual({ ok: false, reason: 'invalid_state' });
    expect(fixture.battle.submitAnswer('left', WRONG)).toEqual({ ok: false, reason: 'invalid_state' });

    expect(resolutions(fixture.events)).toHaveLength(1);
    expect(fixture.battle.getSnapshot().sides).toMatchObject({ left: { hp: 1000 }, right: { hp: 857 } });
  });

  it('rejects answers from a side that does not answer, and unknown answer ids', () => {
    const fixture = makeBattle();
    fixture.toFirstQuestion();
    expect(fixture.battle.submitAnswer('right', CORRECT)).toEqual({ ok: false, reason: 'side_does_not_answer' });
    expect(fixture.battle.submitAnswer('left', 'Z' as AnswerId)).toEqual({ ok: false, reason: 'unknown_answer' });
    expect(resolutions(fixture.events)).toHaveLength(0);
    expect(fixture.battle.getSnapshot().state).toBe('questionActive');
  });

  it('accepts answers only while a question is active', () => {
    const fixture = makeBattle();
    expect(fixture.battle.submitAnswer('left', CORRECT)).toEqual({ ok: false, reason: 'invalid_state' }); // idle
    fixture.battle.start();
    expect(fixture.battle.submitAnswer('left', CORRECT)).toEqual({ ok: false, reason: 'invalid_state' }); // preparing
    fixture.battle.update(2000);
    fixture.battle.pause();
    expect(fixture.battle.submitAnswer('left', CORRECT)).toEqual({ ok: false, reason: 'invalid_state' }); // paused
    fixture.battle.resume();
    fixture.battle.submitAnswer('left', CORRECT);
    fixture.battle.completeAnimation();
    expect(fixture.battle.getSnapshot().state).toBe('feedback');
    expect(fixture.battle.submitAnswer('left', CORRECT)).toEqual({ ok: false, reason: 'invalid_state' }); // feedback
    expect(resolutions(fixture.events)).toHaveLength(1);
  });

  it('stops the question clock once the answer is resolved', () => {
    const fixture = makeBattle();
    fixture.toFirstQuestion();
    fixture.answerAfter(4000, CORRECT);
    fixture.battle.update(500);
    expect(fixture.battle.getSnapshot().questionRemainingMs).toBe(11_000);
    fixture.battle.update(60_000);
    fixture.battle.update(60_000);
    expect(resolutions(fixture.events).map((resolution) => resolution.outcome)).toEqual(['correct']);
  });

  it('moves on to a new question after the animation and feedback', () => {
    const fixture = makeBattle();
    fixture.toFirstQuestion();
    const first = fixture.battle.getSnapshot().question?.question.id;
    fixture.answerAfter(1000, CORRECT);
    fixture.toNextQuestion();

    const snapshot = fixture.battle.getSnapshot();
    expect(snapshot).toMatchObject({ state: 'questionActive', round: 2, questionRemainingMs: 15_000, roundResolutions: {} });
    expect(snapshot.question?.question.id).not.toBe(first);
    expect(stateChanges(fixture.events).slice(-4)).toEqual([
      'answerResolving→attackAnimation',
      'attackAnimation→feedback',
      'feedback→nextQuestion',
      'nextQuestion→questionActive',
    ]);
  });
});

describe('question timeout', () => {
  it('resolves as a timeout exactly once, with the timeout penalty', () => {
    const fixture = makeBattle({ config: { damage: { timeoutPenalty: 45, wrongAnswerPenalty: 30 } } });
    fixture.toFirstQuestion();
    fixture.battle.update(14_999);
    expect(resolutions(fixture.events)).toHaveLength(0);
    fixture.battle.update(1);

    expect(resolutions(fixture.events)).toHaveLength(1);
    expect(resolutions(fixture.events)[0]).toMatchObject({
      outcome: 'timeout',
      chosenAnswerId: null,
      responseMs: 15_000,
      hit: { kind: 'penalty', target: 'left', damage: 45, targetHp: 955 },
    });
    expect(fixture.battle.getSnapshot()).toMatchObject({ state: 'attackAnimation', questionRemainingMs: 0 });

    for (let i = 0; i < 5; i++) fixture.battle.update(50);
    expect(resolutions(fixture.events)).toHaveLength(1);
    expect(fixture.battle.getSnapshot().sides.left).toMatchObject({ hp: 955, stats: { timeouts: 1, incorrect: 0 } });
  });

  it('resolves once even when a single update overshoots by a long way', () => {
    const fixture = makeBattle();
    fixture.toFirstQuestion();
    fixture.battle.update(10_000_000);
    expect(resolutions(fixture.events)).toHaveLength(1);
    expect(fixture.battle.getSnapshot().sides.left.hp).toBe(970);
    expect(fixture.battle.getSnapshot().state).toBe('attackAnimation');
  });

  it('rejects an answer that arrives after the timeout', () => {
    const fixture = makeBattle();
    fixture.toFirstQuestion();
    fixture.battle.update(15_000);
    expect(fixture.battle.submitAnswer('left', CORRECT)).toEqual({ ok: false, reason: 'invalid_state' });
    expect(fixture.battle.getSnapshot().sides.right.hp).toBe(1000);
  });

  it('does not record a response time for a timeout', () => {
    const fixture = makeBattle();
    fixture.toFirstQuestion();
    fixture.battle.update(15_000);
    expect(fixture.battle.getSnapshot().sides.left.stats.responseTimesMs).toEqual([]);
  });

  it('honours a question-specific time limit', () => {
    const fixture = makeBattle({ questions: makeQuestions(3, { timeLimit: 5 }) });
    fixture.toFirstQuestion();
    expect(fixture.battle.getSnapshot().questionLimitMs).toBe(5000);
    fixture.battle.update(5000);
    expect(resolutions(fixture.events)[0]?.outcome).toBe('timeout');
  });
});

describe('time handling', () => {
  it('ignores zero, negative and non-finite updates', () => {
    const fixture = makeBattle();
    fixture.toFirstQuestion();
    for (const value of [0, -500, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      fixture.battle.update(value);
    }
    expect(fixture.battle.getSnapshot()).toMatchObject({ state: 'questionActive', questionRemainingMs: 15_000, battleRemainingMs: 180_000 });
  });

  it('runs the battle clock only while a question is active', () => {
    const fixture = makeBattle();
    fixture.battle.start();
    fixture.battle.update(1500); // intro
    expect(fixture.battle.getSnapshot().battleRemainingMs).toBe(180_000);
    fixture.answerAfter(1000, CORRECT);
    fixture.battle.update(900); // animation
    fixture.battle.update(1500); // feedback
    expect(fixture.battle.getSnapshot()).toMatchObject({ state: 'questionActive', round: 2, battleRemainingMs: 179_000 });
  });

  it('ends the attack animation by time or as soon as the renderer reports it finished', () => {
    const timed = makeBattle();
    timed.toFirstQuestion();
    timed.answerAfter(1000, CORRECT);
    expect(timed.battle.getSnapshot().stateRemainingMs).toBe(900);
    timed.battle.update(899);
    expect(timed.battle.getSnapshot().state).toBe('attackAnimation');
    timed.battle.update(1);
    expect(timed.battle.getSnapshot().state).toBe('feedback');

    const signalled = makeBattle();
    signalled.toFirstQuestion();
    expect(signalled.battle.completeAnimation()).toEqual({ ok: false, reason: 'invalid_state' });
    signalled.answerAfter(1000, CORRECT);
    expect(signalled.battle.completeAnimation().ok).toBe(true);
    expect(signalled.battle.getSnapshot().state).toBe('feedback');
    expect(signalled.battle.completeAnimation()).toEqual({ ok: false, reason: 'invalid_state' });
  });

  it('shows feedback longer after a mistake, unless immediate feedback is off', () => {
    const feedbackTime = (answer: AnswerId, feedback: 'immediate' | 'afterBattle' | 'none') => {
      const fixture = makeBattle({ config: { learning: { feedback } } });
      fixture.toFirstQuestion();
      fixture.answerAfter(1000, answer);
      fixture.battle.completeAnimation();
      return fixture.battle.getSnapshot().stateRemainingMs;
    };
    expect(feedbackTime(CORRECT, 'immediate')).toBe(1500);
    expect(feedbackTime(WRONG, 'immediate')).toBe(6000);
    expect(feedbackTime(WRONG, 'afterBattle')).toBe(1500);
    expect(feedbackTime(WRONG, 'none')).toBe(1500);
  });

  it('lets the player skip the feedback pause, and only then', () => {
    const fixture = makeBattle();
    fixture.toFirstQuestion();
    expect(fixture.battle.skipFeedback()).toEqual({ ok: false, reason: 'invalid_state' });
    fixture.answerAfter(1000, WRONG);
    expect(fixture.battle.skipFeedback()).toEqual({ ok: false, reason: 'invalid_state' });
    fixture.battle.completeAnimation();
    expect(fixture.battle.skipFeedback().ok).toBe(true);
    expect(fixture.battle.getSnapshot()).toMatchObject({ state: 'questionActive', round: 2 });
  });

  it('shortens waits, but not question time, at a higher battle speed', () => {
    const fixture = makeBattle({ config: { game: { battleSpeed: 2 } } });
    fixture.battle.start();
    expect(fixture.battle.getSnapshot().stateRemainingMs).toBe(750);
    fixture.battle.update(750);
    expect(fixture.battle.getSnapshot()).toMatchObject({ state: 'questionActive', questionLimitMs: 15_000 });
    fixture.answerAfter(1000, CORRECT);
    expect(fixture.battle.getSnapshot().stateRemainingMs).toBe(450);
  });
});

describe('pause, resume and cancel', () => {
  it('freezes every timer while paused and resumes where it stopped', () => {
    const fixture = makeBattle();
    fixture.toFirstQuestion();
    fixture.battle.update(3000);

    expect(fixture.battle.pause().ok).toBe(true);
    expect(fixture.battle.getSnapshot()).toMatchObject({ state: 'paused', pausedFrom: 'questionActive' });
    fixture.battle.update(500_000);
    expect(fixture.battle.getSnapshot()).toMatchObject({ questionRemainingMs: 12_000, battleRemainingMs: 177_000 });
    expect(resolutions(fixture.events)).toHaveLength(0);

    expect(fixture.battle.resume().ok).toBe(true);
    expect(fixture.battle.getSnapshot()).toMatchObject({ state: 'questionActive', pausedFrom: null, questionRemainingMs: 12_000 });
    fixture.battle.update(12_000);
    expect(resolutions(fixture.events).map((resolution) => resolution.outcome)).toEqual(['timeout']);
  });

  it('can pause during the intro, the animation and the feedback, returning to the same state', () => {
    const fixture = makeBattle();
    fixture.battle.start();
    for (const expected of ['preparing', 'attackAnimation', 'feedback'] as const) {
      if (expected === 'attackAnimation') {
        fixture.battle.update(1500);
        fixture.battle.submitAnswer('left', CORRECT);
      }
      if (expected === 'feedback') fixture.battle.completeAnimation();
      const before = fixture.battle.getSnapshot().stateRemainingMs;
      expect(fixture.battle.pause().ok).toBe(true);
      fixture.battle.update(99_999);
      expect(fixture.battle.resume().ok).toBe(true);
      expect(fixture.battle.getSnapshot()).toMatchObject({ state: expected, stateRemainingMs: before });
    }
  });

  it('rejects pause and resume when they make no sense', () => {
    const fixture = makeBattle();
    expect(fixture.battle.pause()).toEqual({ ok: false, reason: 'invalid_state' }); // idle
    expect(fixture.battle.resume()).toEqual({ ok: false, reason: 'invalid_state' });
    fixture.toFirstQuestion();
    expect(fixture.battle.resume()).toEqual({ ok: false, reason: 'invalid_state' }); // not paused
    fixture.battle.pause();
    expect(fixture.battle.pause()).toEqual({ ok: false, reason: 'invalid_state' }); // already paused
  });

  it('keeps the combo across a pause', () => {
    const fixture = makeBattle();
    fixture.toFirstQuestion();
    fixture.answerAfter(1000, CORRECT);
    fixture.battle.pause();
    fixture.battle.resume();
    fixture.toNextQuestion();
    fixture.answerAfter(1000, CORRECT);
    expect(fixture.battle.getSnapshot().sides.left.combo).toBe(2);
  });

  it('cancels from any unfinished state, with no winner, and accepts nothing afterwards', () => {
    const reach: Record<string, (fixture: ReturnType<typeof makeBattle>) => void> = {
      idle: () => undefined,
      preparing: (fixture) => fixture.battle.start(),
      questionActive: (fixture) => fixture.toFirstQuestion(),
      attackAnimation: (fixture) => (fixture.toFirstQuestion(), fixture.answerAfter(1000, CORRECT)),
      feedback: (fixture) => (fixture.toFirstQuestion(), fixture.answerAfter(1000, CORRECT), fixture.battle.completeAnimation()),
      paused: (fixture) => (fixture.toFirstQuestion(), fixture.battle.pause()),
    };
    for (const [state, arrange] of Object.entries(reach)) {
      const fixture = makeBattle();
      arrange(fixture);
      expect(fixture.battle.getSnapshot().state).toBe(state);

      expect(fixture.battle.cancel().ok).toBe(true);
      const snapshot = fixture.battle.getSnapshot();
      expect(snapshot.state).toBe('cancelled');
      expect(snapshot.result).toMatchObject({ winner: null, reason: 'cancelled' });
      expect(fixture.events.at(-1)?.type).toBe('battleEnded');

      expect(fixture.battle.cancel()).toEqual({ ok: false, reason: 'battle_over' });
      expect(fixture.battle.submitAnswer('left', CORRECT)).toEqual({ ok: false, reason: 'battle_over' });
      expect(fixture.battle.start()).toEqual({ ok: false, reason: 'battle_over' });
      expect(fixture.battle.pause()).toEqual({ ok: false, reason: 'battle_over' });
      expect(fixture.battle.resume()).toEqual({ ok: false, reason: 'battle_over' });
      fixture.battle.update(100_000);
      expect(fixture.battle.getSnapshot().state).toBe('cancelled');
    }
  });
});

describe('combo', () => {
  it('grows with consecutive correct answers and raises damage', () => {
    const fixture = makeBattle();
    fixture.toFirstQuestion();
    const damage: number[] = [];
    for (let i = 0; i < 3; i++) {
      fixture.answerAfter(1000, CORRECT);
      damage.push(resolutions(fixture.events).at(-1)?.hit.damage ?? -1);
      expect(fixture.battle.getSnapshot().sides.left.combo).toBe(i + 1);
      fixture.toNextQuestion();
    }
    expect(damage).toEqual([143, 158, 172]);
    expect(fixture.battle.getSnapshot().sides.right.hp).toBe(1000 - 143 - 158 - 172);
  });

  it('is broken by a wrong answer', () => {
    const fixture = makeBattle();
    fixture.toFirstQuestion();
    for (const answer of [CORRECT, CORRECT, WRONG, CORRECT]) {
      fixture.answerAfter(1000, answer);
      fixture.toNextQuestion();
    }
    expect(resolutions(fixture.events).map((resolution) => resolution.hit.combo)).toEqual([1, 2, 0, 1]);
    expect(resolutions(fixture.events).at(-1)?.hit.damage).toBe(143);
    expect(fixture.battle.getSnapshot().sides.left).toMatchObject({ combo: 1, stats: { maxCombo: 2 } });
  });

  it('is broken by a timeout', () => {
    const fixture = makeBattle();
    fixture.toFirstQuestion();
    fixture.answerAfter(1000, CORRECT);
    fixture.toNextQuestion();
    fixture.answerAfter(1000, CORRECT);
    fixture.toNextQuestion();
    expect(fixture.battle.getSnapshot().sides.left.combo).toBe(2);
    fixture.battle.update(15_000);
    expect(fixture.battle.getSnapshot().sides.left).toMatchObject({ combo: 0, stats: { maxCombo: 2 } });
  });

  it('stops growing the multiplier at the configured cap', () => {
    const fixture = makeBattle({
      config: { battle: { enemyHP: 100_000 }, damage: { comboStep: 0.5, comboMaxMultiplier: 2 } },
      questions: makeQuestions(8),
    });
    fixture.toFirstQuestion();
    for (let i = 0; i < 5; i++) {
      fixture.answerAfter(15_000 - 1, CORRECT); // slowest possible: speed hit ≈ 50
      fixture.toNextQuestion();
    }
    expect(resolutions(fixture.events).map((resolution) => resolution.hit.damage)).toEqual([50, 75, 100, 100, 100]);
  });

  it('starts from zero in every battle', () => {
    expect(makeBattle().battle.getSnapshot().sides.left.combo).toBe(0);
  });
});

describe('critical hits', () => {
  it('multiplies damage when the injected roll is below the chance', () => {
    const fixture = makeBattle({ criticalRolls: [0.05, 0.5] });
    fixture.toFirstQuestion();
    fixture.answerAfter(1000, CORRECT);
    fixture.toNextQuestion();
    fixture.answerAfter(1000, CORRECT);

    const [first, second] = resolutions(fixture.events);
    expect(first?.hit).toMatchObject({ critical: true, damage: 215 });
    expect(second?.hit).toMatchObject({ critical: false, damage: 158 });
    expect(fixture.battle.getSnapshot().sides.left.stats.criticals).toBe(1);
  });

  it('rolls once per correct answer and never for a mistake', () => {
    const fixture = makeBattle({ criticalRolls: [0.05] });
    fixture.toFirstQuestion();
    fixture.answerAfter(1000, WRONG); // must not use up the critical roll
    fixture.toNextQuestion();
    fixture.battle.update(15_000); // nor must a timeout
    fixture.toNextQuestion();
    fixture.answerAfter(1000, CORRECT);
    expect(resolutions(fixture.events).map((resolution) => resolution.hit.critical)).toEqual([false, false, true]);
  });

  it('follows the configured chance and multiplier', () => {
    const always = makeBattle({ config: { damage: { criticalChance: 1, criticalMultiplier: 2 } }, criticalRolls: [0.99] });
    always.toFirstQuestion();
    always.answerAfter(0, CORRECT);
    expect(resolutions(always.events)[0]?.hit).toMatchObject({ critical: true, damage: 300 });

    const never = makeBattle({ config: { damage: { criticalChance: 0 } }, criticalRolls: [0] });
    never.toFirstQuestion();
    never.answerAfter(0, CORRECT);
    expect(resolutions(never.events)[0]?.hit).toMatchObject({ critical: false, damage: 150 });
  });

  it('uses a critical or combo skill when the character has one', () => {
    const skill = (id: string, trigger: Skill['trigger'], damageMultiplier: number): Skill => ({ ...SLASH, id, trigger, damageMultiplier });
    const skills = [skill('normal', 'normal', 1), skill('finisher', 'critical', 2), skill('chain', 'combo', 1.5)];

    expect(pickSkill(skills, false, 1)?.id).toBe('normal');
    expect(pickSkill(skills, false, 3)?.id).toBe('chain');
    expect(pickSkill(skills, true, 3)?.id).toBe('finisher');
    expect(pickSkill([skill('only', 'combo', 1)], false, 1)?.id).toBe('only');
    expect(pickSkill([], true, 9)).toBeNull();

    const fixture = makeBattle({ left: { skills }, criticalRolls: [0.01] });
    fixture.toFirstQuestion();
    fixture.answerAfter(0, CORRECT);
    expect(resolutions(fixture.events)[0]?.hit).toMatchObject({ skill: { id: 'finisher' }, damage: 450 });
  });
});

describe('HP and the end of the battle', () => {
  it('never takes HP below zero and records only the HP actually lost', () => {
    const fixture = makeBattle({ config: { battle: { enemyHP: 100 } } });
    fixture.toFirstQuestion();
    fixture.answerAfter(1000, CORRECT);

    const hit = resolutions(fixture.events)[0]?.hit;
    expect(hit).toMatchObject({ damage: 143, hpLost: 100, targetHp: 0, ko: true });
    const { left, right } = fixture.battle.getSnapshot().sides;
    expect(right.hp).toBe(0);
    expect(left.stats.damageDealt).toBe(100);
    expect(right.stats.damageTaken).toBe(100);
  });

  it('declares victory by knockout once the blow has landed', () => {
    const fixture = makeBattle({ config: { battle: { enemyHP: 100 } } });
    fixture.toFirstQuestion();
    fixture.answerAfter(1000, CORRECT);
    expect(fixture.battle.getSnapshot()).toMatchObject({ state: 'attackAnimation', result: null });

    fixture.battle.update(900);
    const snapshot = fixture.battle.getSnapshot();
    expect(snapshot.state).toBe('victory');
    expect(snapshot.result).toMatchObject({ winner: 'left', reason: 'ko', rounds: 1 });
    expect(snapshot.result?.history).toHaveLength(1);
    expect(fixture.events.at(-1)).toMatchObject({ type: 'battleEnded', result: { winner: 'left' } });
    expect(stateChanges(fixture.events).at(-1)).toBe('attackAnimation→victory');
  });

  it('declares defeat when a penalty takes the player to zero, without going negative', () => {
    const fixture = makeBattle({ config: { battle: { playerHP: 20 } } });
    fixture.toFirstQuestion();
    fixture.answerAfter(1000, WRONG);
    expect(resolutions(fixture.events)[0]?.hit).toMatchObject({ damage: 30, hpLost: 20, targetHp: 0, ko: true });
    fixture.battle.completeAnimation();
    expect(fixture.battle.getSnapshot()).toMatchObject({ state: 'defeat', result: { winner: 'right', reason: 'ko' } });
  });

  it('declares defeat when a timeout takes the player to zero', () => {
    const fixture = makeBattle({ config: { battle: { playerHP: 30 } } });
    fixture.toFirstQuestion();
    fixture.battle.update(15_000);
    fixture.battle.update(900);
    expect(fixture.battle.getSnapshot()).toMatchObject({ state: 'defeat', result: { winner: 'right', reason: 'ko' } });
  });

  it('accepts nothing after the battle has ended', () => {
    const fixture = makeBattle({ config: { battle: { enemyHP: 100 } } });
    fixture.toFirstQuestion();
    fixture.answerAfter(1000, CORRECT);
    fixture.battle.completeAnimation();
    const before = JSON.stringify(fixture.battle.getSnapshot());
    const eventCount = fixture.events.length;

    expect(fixture.battle.submitAnswer('left', CORRECT)).toEqual({ ok: false, reason: 'battle_over' });
    expect(fixture.battle.completeAnimation()).toEqual({ ok: false, reason: 'battle_over' });
    expect(fixture.battle.skipFeedback()).toEqual({ ok: false, reason: 'battle_over' });
    fixture.battle.update(1_000_000);

    expect(JSON.stringify(fixture.battle.getSnapshot())).toBe(before);
    expect(fixture.events).toHaveLength(eventCount);
  });

  it('ends in a draw when time runs out with both sides untouched', () => {
    const fixture = makeBattle({ config: { battle: { duration: 10 } } });
    fixture.toFirstQuestion();
    fixture.battle.update(9_999);
    expect(fixture.battle.getSnapshot().state).toBe('questionActive');
    fixture.battle.update(1);
    const snapshot = fixture.battle.getSnapshot();
    expect(snapshot).toMatchObject({ state: 'draw', battleRemainingMs: 0, result: { winner: null, reason: 'time' } });
    expect(resolutions(fixture.events)).toHaveLength(0); // the unanswered question carries no penalty
  });

  it('awards a timed-out battle to the side with the larger share of HP left', () => {
    const play = (answer: AnswerId) => {
      const fixture = makeBattle({ config: { battle: { duration: 10 } } });
      fixture.toFirstQuestion();
      fixture.answerAfter(1000, answer);
      fixture.toNextQuestion();
      fixture.battle.update(9_000);
      return fixture.battle.getSnapshot();
    };
    expect(play(CORRECT)).toMatchObject({ state: 'victory', result: { winner: 'left', reason: 'time' } });
    expect(play(WRONG)).toMatchObject({ state: 'defeat', result: { winner: 'right', reason: 'time' } });
  });

  it('compares shares of HP, not absolute HP', () => {
    const fixture = makeBattle({ config: { battle: { duration: 18, playerHP: 100, enemyHP: 1000 } } });
    fixture.toFirstQuestion();
    fixture.answerAfter(1000, WRONG); // player: 70 of 100 left (70%)
    fixture.toNextQuestion();
    for (let i = 0; i < 3; i++) {
      fixture.answerAfter(1000, CORRECT); // opponent loses 143 + 158 + 172
      fixture.toNextQuestion();
    }
    fixture.battle.update(14_000); // the battle clock runs out mid-question
    const { result } = fixture.battle.getSnapshot();
    expect(result?.sides.left.hp).toBe(70);
    expect(result?.sides.right.hp).toBe(527); // 52.7%: more HP, smaller share
    expect(result).toMatchObject({ winner: 'left', reason: 'time' });
  });

  it('resolves a question timeout before the time limit when both expire together', () => {
    const fixture = makeBattle({ config: { battle: { duration: 15 } } });
    fixture.toFirstQuestion();
    fixture.battle.update(15_000);

    expect(resolutions(fixture.events).map((resolution) => resolution.outcome)).toEqual(['timeout']);
    expect(fixture.battle.getSnapshot()).toMatchObject({ state: 'attackAnimation', battleRemainingMs: 0 });
    fixture.toNextQuestion();
    expect(fixture.battle.getSnapshot()).toMatchObject({ state: 'defeat', round: 1, result: { winner: 'right', reason: 'time' } });
    expect(stateChanges(fixture.events).slice(-2)).toEqual(['feedback→nextQuestion', 'nextQuestion→defeat']);
  });

  it('reports a knockout rather than time when both happen together', () => {
    const fixture = makeBattle({ config: { battle: { duration: 15, playerHP: 30 } } });
    fixture.toFirstQuestion();
    fixture.battle.update(15_000);
    fixture.battle.completeAnimation();
    expect(fixture.battle.getSnapshot()).toMatchObject({ state: 'defeat', result: { winner: 'right', reason: 'ko' } });
  });

  it('gives the same result every time for the same simultaneous ending', () => {
    const run = () => {
      const fixture = makeBattle({ config: { battle: { duration: 15 } } });
      fixture.toFirstQuestion();
      fixture.battle.update(15_000);
      fixture.toNextQuestion();
      return JSON.stringify(fixture.battle.getSnapshot().result);
    };
    expect(run()).toBe(run());
  });

  it('never ends on time when there is no time limit', () => {
    const fixture = makeBattle({ config: { battle: { duration: 0 } } });
    expect(fixture.battle.getSnapshot().battleRemainingMs).toBeNull();
    fixture.toFirstQuestion();
    for (let i = 0; i < 20; i++) {
      fixture.answerAfter(14_000, WRONG);
      fixture.toNextQuestion();
    }
    expect(fixture.battle.getSnapshot()).toMatchObject({ state: 'questionActive', round: 21, battleRemainingMs: null });
  });

  it('ends after the configured number of questions', () => {
    const fixture = makeBattle({ config: { battle: { maxQuestions: 2 } } });
    fixture.toFirstQuestion();
    fixture.answerAfter(1000, CORRECT);
    fixture.toNextQuestion();
    expect(fixture.battle.getSnapshot()).toMatchObject({ state: 'questionActive', round: 2 });
    fixture.answerAfter(1000, WRONG);
    fixture.toNextQuestion();
    expect(fixture.battle.getSnapshot()).toMatchObject({ state: 'victory', round: 2, result: { winner: 'left', reason: 'questions', rounds: 2 } });
  });
});

describe('snapshots and events', () => {
  it('hands out copies that cannot change the battle', () => {
    const fixture = makeBattle();
    fixture.toFirstQuestion();
    fixture.answerAfter(1000, CORRECT);
    const snapshot = fixture.battle.getSnapshot();
    snapshot.sides.left.hp = 1;
    snapshot.sides.left.stats.correct = 99;
    snapshot.sides.left.stats.responseTimesMs.push(123);
    snapshot.roundResolutions = {};

    const fresh = fixture.battle.getSnapshot();
    expect(fresh.sides.left).toMatchObject({ hp: 1000, stats: { correct: 1, responseTimesMs: [1000] } });
    expect(fresh.roundResolutions.left).toBeDefined();
  });

  it('stops notifying a listener that has unsubscribed', () => {
    const fixture = makeBattle();
    const seen: string[] = [];
    const unsubscribe = fixture.battle.on((event) => seen.push(event.type));
    fixture.battle.start();
    unsubscribe();
    fixture.battle.update(5000);
    expect(seen).toEqual(['stateChanged', 'battleStarted']);
  });

  it('summarises a side for the results screen', () => {
    const fixture = makeBattle();
    fixture.toFirstQuestion();
    fixture.answerAfter(1000, CORRECT);
    fixture.toNextQuestion();
    fixture.answerAfter(3000, CORRECT);
    fixture.toNextQuestion();
    fixture.answerAfter(5000, WRONG);
    fixture.toNextQuestion();
    fixture.battle.update(15_000);

    expect(summarize(fixture.battle.getSnapshot().sides.left.stats)).toEqual({
      questions: 4,
      correct: 2,
      incorrect: 1,
      timeouts: 1,
      accuracy: 0.5,
      averageResponseMs: 3000,
      maxCombo: 2,
      criticals: 0,
      damageDealt: 143 + 143,
      damageTaken: 60,
    });
    expect(summarize(fixture.battle.getSnapshot().sides.right.stats)).toMatchObject({ questions: 0, accuracy: 0, averageResponseMs: null });
  });
});

describe('two answering sides', () => {
  it('gives both the same question and resolves each answer as it arrives', () => {
    const fixture = makeBattle({ bothAnswer: true });
    fixture.toFirstQuestion();
    fixture.battle.update(1000);

    expect(fixture.battle.submitAnswer('left', CORRECT).ok).toBe(true);
    expect(fixture.battle.getSnapshot()).toMatchObject({ state: 'questionActive', sides: { right: { hp: 857 } } });
    expect(fixture.battle.submitAnswer('left', WRONG)).toEqual({ ok: false, reason: 'already_answered' });

    fixture.battle.update(4000);
    expect(fixture.battle.submitAnswer('right', CORRECT).ok).toBe(true);
    const snapshot = fixture.battle.getSnapshot();
    expect(snapshot.state).toBe('attackAnimation');
    expect(snapshot.sides).toMatchObject({ left: { hp: 1000 - 117, combo: 1 }, right: { hp: 857, combo: 1 } });
    expect(Object.keys(snapshot.roundResolutions).sort()).toEqual(['left', 'right']);
  });

  it('times out only the side that has not answered', () => {
    const fixture = makeBattle({ bothAnswer: true });
    fixture.toFirstQuestion();
    fixture.answerAfter(1000, CORRECT);
    fixture.battle.update(14_000);
    expect(resolutions(fixture.events).map((resolution) => [resolution.side, resolution.outcome])).toEqual([
      ['left', 'correct'],
      ['right', 'timeout'],
    ]);
    expect(fixture.battle.getSnapshot().sides).toMatchObject({ left: { hp: 1000 }, right: { hp: 857 - 30 } });
  });

  it('ends the question at once on a knockout, without resolving the other side', () => {
    const fixture = makeBattle({ bothAnswer: true, config: { battle: { enemyHP: 100 } } });
    fixture.toFirstQuestion();
    fixture.answerAfter(1000, CORRECT);
    expect(fixture.battle.getSnapshot().state).toBe('attackAnimation');
    expect(fixture.battle.submitAnswer('right', CORRECT)).toEqual({ ok: false, reason: 'invalid_state' });
    fixture.battle.completeAnimation();
    expect(fixture.battle.getSnapshot()).toMatchObject({ state: 'victory', result: { winner: 'left', reason: 'ko' } });
    expect(resolutions(fixture.events)).toHaveLength(1);
  });
});
