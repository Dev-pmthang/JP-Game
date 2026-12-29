import { describe, expect, it } from 'vitest';
import { applyDifficulty } from '../../src/core/config/difficulty';
import { answersOf, applyAnswer, MASTERY_STREAK, needsReview, overallStats, toBattleRecord } from '../../src/core/progress/progress';
import { BattleRecordSchema, type BattleRecord, type QuestionProgress } from '../../src/core/schemas/progress';
import { CORRECT, makeBattle, makeConfig, WRONG } from './helpers/battleFixture';

const AT = '2026-12-29T10:00:00.000Z';
const LATER = '2026-12-29T11:00:00.000Z';

describe('question progress', () => {
  it('starts from nothing and counts each kind of outcome', () => {
    let progress: QuestionProgress | undefined;
    progress = applyAnswer(progress, { questionId: 'Q1', outcome: 'incorrect' }, AT);
    expect(progress).toEqual({ questionId: 'Q1', correct: 0, incorrect: 1, timeouts: 0, streak: 0, lastOutcome: 'incorrect', lastAnsweredAt: AT });
    progress = applyAnswer(progress, { questionId: 'Q1', outcome: 'timeout' }, AT);
    progress = applyAnswer(progress, { questionId: 'Q1', outcome: 'correct' }, LATER);
    expect(progress).toEqual({ questionId: 'Q1', correct: 1, incorrect: 1, timeouts: 1, streak: 1, lastOutcome: 'correct', lastAnsweredAt: LATER });
  });

  it('does not change the progress it was given', () => {
    const before = applyAnswer(undefined, { questionId: 'Q1', outcome: 'correct' }, AT);
    const copy = { ...before };
    applyAnswer(before, { questionId: 'Q1', outcome: 'incorrect' }, LATER);
    expect(before).toEqual(copy);
  });

  it('a mistake resets the streak', () => {
    let progress = applyAnswer(undefined, { questionId: 'Q1', outcome: 'correct' }, AT);
    progress = applyAnswer(progress, { questionId: 'Q1', outcome: 'correct' }, AT);
    expect(progress.streak).toBe(2);
    expect(applyAnswer(progress, { questionId: 'Q1', outcome: 'timeout' }, AT).streak).toBe(0);
  });
});

describe('review list', () => {
  const after = (...outcomes: ('correct' | 'incorrect' | 'timeout')[]): QuestionProgress =>
    outcomes.reduce<QuestionProgress | undefined>((progress, outcome) => applyAnswer(progress, { questionId: 'Q1', outcome }, AT), undefined) as QuestionProgress;

  it('never lists a question that was only ever answered correctly', () => {
    expect(needsReview(after('correct'))).toBe(false);
    expect(needsReview(after('correct', 'correct', 'correct'))).toBe(false);
  });

  it('lists a question after a wrong answer or a timeout', () => {
    expect(needsReview(after('incorrect'))).toBe(true);
    expect(needsReview(after('timeout'))).toBe(true);
    expect(needsReview(after('correct', 'correct', 'incorrect'))).toBe(true);
  });

  it(`keeps it listed until ${MASTERY_STREAK} correct answers in a row`, () => {
    expect(needsReview(after('incorrect', 'correct'))).toBe(true);
    expect(needsReview(after('incorrect', 'correct', 'correct'))).toBe(false);
    expect(needsReview(after('incorrect', 'correct', 'incorrect', 'correct'))).toBe(true);
  });
});

describe('battle record', () => {
  const resultOf = (fixture: ReturnType<typeof makeBattle>) => {
    const { result } = fixture.battle.getSnapshot();
    if (!result) throw new Error('The battle should be over');
    return result;
  };

  function finishedBattle() {
    const fixture = makeBattle({ config: { battle: { enemyHP: 200 } } });
    fixture.toFirstQuestion();
    fixture.answerAfter(1000, WRONG);
    fixture.toNextQuestion();
    fixture.answerAfter(1000, CORRECT);
    fixture.toNextQuestion();
    fixture.answerAfter(1000, CORRECT);
    fixture.battle.completeAnimation();
    return resultOf(fixture);
  }

  it('keeps the outcome and figures of a finished battle, and is valid for storage', () => {
    const record = toBattleRecord(finishedBattle(), 'momo', 'yuki', AT);
    expect(record).toMatchObject({
      finishedAt: AT,
      playerId: 'momo',
      opponentId: 'yuki',
      outcome: 'victory',
      reason: 'ko',
      rounds: 3,
      playerHp: 970,
      playerMaxHp: 1000,
      opponentHp: 0,
      opponentMaxHp: 200,
      questions: 3,
      correct: 2,
      incorrect: 1,
      timeouts: 0,
      averageResponseMs: 1000,
      maxCombo: 2,
      damageDealt: 200,
      damageTaken: 30,
    });
    expect(BattleRecordSchema.safeParse(record).success).toBe(true);
  });

  it("lists the player's answers in order", () => {
    const result = finishedBattle();
    const answers = answersOf(result);
    expect(answers.map((entry) => entry.outcome)).toEqual(['incorrect', 'correct', 'correct']);
    expect(answers.map((entry) => entry.questionId)).toEqual(result.history.map((resolution) => resolution.question.id));
    expect(new Set(answers.map((entry) => entry.questionId)).size).toBe(3);
  });

  it('records defeat and draw from the player side', () => {
    const lost = makeBattle({ config: { battle: { playerHP: 30 } } });
    lost.toFirstQuestion();
    lost.answerAfter(0, WRONG);
    lost.battle.completeAnimation();
    expect(toBattleRecord(resultOf(lost), 'a', 'b', AT)?.outcome).toBe('defeat');

    const drawn = makeBattle({ config: { battle: { duration: 5 } } });
    drawn.toFirstQuestion();
    drawn.battle.update(5000);
    const record = toBattleRecord(resultOf(drawn), 'a', 'b', AT);
    expect(record).toMatchObject({ outcome: 'draw', reason: 'time', questions: 0, averageResponseMs: null });
  });

  it('keeps no record of an abandoned battle', () => {
    const fixture = makeBattle();
    fixture.toFirstQuestion();
    fixture.battle.cancel();
    expect(toBattleRecord(resultOf(fixture), 'a', 'b', AT)).toBeNull();
  });
});

describe('overall statistics', () => {
  const record = (overrides: Partial<BattleRecord>): BattleRecord =>
    BattleRecordSchema.parse({
      finishedAt: AT, playerId: 'a', opponentId: 'b', outcome: 'victory', reason: 'ko', rounds: 5,
      playerHp: 1, playerMaxHp: 1, opponentHp: 0, opponentMaxHp: 1, questions: 5, correct: 5, incorrect: 0,
      timeouts: 0, averageResponseMs: 1000, maxCombo: 5, criticals: 0, damageDealt: 1, damageTaken: 0,
      ...overrides,
    });

  it('is all zero with no battles', () => {
    expect(overallStats([])).toEqual({ battles: 0, victories: 0, defeats: 0, draws: 0, questions: 0, correct: 0, accuracy: 0, bestCombo: 0 });
  });

  it('adds up battles, and weights accuracy by questions rather than by battle', () => {
    const stats = overallStats([
      record({}),
      record({ outcome: 'defeat', questions: 15, correct: 5, incorrect: 10, maxCombo: 3 }),
      record({ outcome: 'draw', questions: 0, correct: 0, maxCombo: 0 }),
    ]);
    expect(stats).toEqual({ battles: 3, victories: 1, defeats: 1, draws: 1, questions: 20, correct: 10, accuracy: 0.5, bestCombo: 5 });
  });
});

describe('difficulty presets', () => {
  const defaults = makeConfig();

  it('normal is the shipped configuration', () => {
    expect(applyDifficulty(defaults, 'normal')).toEqual(defaults);
  });

  it('easy gives more time, cheaper mistakes and a weaker opponent', () => {
    const easy = applyDifficulty(defaults, 'easy');
    expect(easy.difficulty).toBe('easy');
    expect(easy.battle.questionTimeout).toBe(20);
    expect(easy.battle.enemyHP).toBe(800);
    expect(easy.damage.wrongAnswerPenalty).toBe(20);
    expect(easy.damage.timeoutPenalty).toBe(20);
  });

  it('hard gives less time, dearer mistakes and a tougher opponent', () => {
    const hard = applyDifficulty(defaults, 'hard');
    expect(hard.difficulty).toBe('hard');
    expect(hard.battle.questionTimeout).toBe(10);
    expect(hard.battle.enemyHP).toBe(1250);
    expect(hard.damage.wrongAnswerPenalty).toBe(45);
    expect(hard.damage.timeoutPenalty).toBe(45);
  });

  it('changes nothing else, leaves the defaults untouched, and stays valid', () => {
    const copy = structuredClone(defaults);
    const hard = applyDifficulty(defaults, 'hard');
    expect(defaults).toEqual(copy);
    expect(hard.battle.playerHP).toBe(defaults.battle.playerHP);
    expect(hard.damage.baseDamage).toBe(defaults.damage.baseDamage);
    expect(hard.game).toEqual(defaults.game);
    expect(makeConfig(hard)).toEqual(hard);
  });
});
