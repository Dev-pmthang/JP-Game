import { describe, expect, it } from 'vitest';
import { evaluateAnswer, QuizManager } from '../../src/core/quiz/QuizManager';
import { QuestionSchema, type PlayableQuestion } from '../../src/core/schemas/question';
import { createRng } from '../../src/core/util/rng';
import { makeQuestions } from './helpers/battleFixture';

const quizOf = (count: number, seed = 1, shuffleAnswers = false) =>
  new QuizManager(makeQuestions(count), { rng: createRng(seed), shuffleAnswers, defaultTimeLimitSec: 15 });

describe('answer evaluation', () => {
  const question = makeQuestions(1, { correctAnswer: 'C' })[0] as PlayableQuestion;

  it('accepts only the correct answer', () => {
    expect(evaluateAnswer(question, 'C')).toBe(true);
    for (const wrong of ['A', 'B', 'D'] as const) expect(evaluateAnswer(question, wrong)).toBe(false);
  });
});

describe('QuizManager', () => {
  it('refuses to start with no playable questions', () => {
    const unreviewed = makeQuestions(3, { correctAnswer: undefined, status: 'needs_review' });
    expect(() => new QuizManager([], { rng: createRng(1), shuffleAnswers: false, defaultTimeLimitSec: 15 })).toThrow(
      'No playable questions',
    );
    expect(
      () => new QuizManager(unreviewed, { rng: createRng(1), shuffleAnswers: false, defaultTimeLimitSec: 15 }),
    ).toThrow('No playable questions');
  });

  it('never serves a question that awaits review', () => {
    const flagged = QuestionSchema.parse({ ...makeQuestions(1)[0], id: 'FLAGGED', status: 'needs_review' });
    const quiz = new QuizManager([...makeQuestions(3), flagged], {
      rng: createRng(5),
      shuffleAnswers: false,
      defaultTimeLimitSec: 15,
    });
    expect(quiz.size).toBe(3);
    const served = Array.from({ length: 30 }, () => quiz.next().question.id);
    expect(served).not.toContain('FLAGGED');
  });

  it('uses every question once before repeating any', () => {
    const quiz = quizOf(6);
    for (let cycle = 0; cycle < 4; cycle++) {
      const ids = Array.from({ length: 6 }, () => quiz.next().question.id);
      expect(new Set(ids).size).toBe(6);
    }
  });

  it('never shows the same question twice in a row, even across a reshuffle', () => {
    for (const size of [2, 3, 5]) {
      for (let seed = 1; seed <= 25; seed++) {
        const quiz = quizOf(size, seed);
        let previous = '';
        for (let i = 0; i < size * 6; i++) {
          const id = quiz.next().question.id;
          expect(id).not.toBe(previous);
          previous = id;
        }
      }
    }
  });

  it('keeps working with a single question', () => {
    const quiz = quizOf(1);
    expect([quiz.next().question.id, quiz.next().question.id]).toEqual(['Q1', 'Q1']);
  });

  it('gives the same order for the same seed and a different one for another seed', () => {
    const order = (seed: number) => {
      const quiz = quizOf(12, seed);
      return Array.from({ length: 12 }, () => quiz.next().question.id).join(',');
    };
    expect(order(7)).toBe(order(7));
    expect(order(7)).not.toBe(order(8));
  });

  it('keeps the written answer order when shuffling is off', () => {
    const prepared = quizOf(1).next();
    expect(prepared.choices).toEqual([
      { label: 'A', id: 'A', text: 'に' },
      { label: 'B', id: 'B', text: 'を' },
      { label: 'C', id: 'C', text: 'で' },
      { label: 'D', id: 'D', text: 'が' },
    ]);
  });

  it('shuffles positions but keeps each answer tied to its own id', () => {
    let reordered = false;
    for (let seed = 1; seed <= 20; seed++) {
      const prepared = quizOf(1, seed, true).next();
      expect(prepared.choices.map((choice) => choice.label)).toEqual(['A', 'B', 'C', 'D']);
      expect(prepared.choices.map((choice) => choice.id).sort()).toEqual(['A', 'B', 'C', 'D']);
      for (const choice of prepared.choices) {
        const original = prepared.question.answers.find((answer) => answer.id === choice.id);
        expect(choice.text).toBe(original?.text);
      }
      // The correct answer is still found by id wherever it is displayed.
      const correct = prepared.choices.find((choice) => evaluateAnswer(prepared.question, choice.id));
      expect(correct?.text).toBe('に');
      if (prepared.choices[0]?.id !== 'A') reordered = true;
    }
    expect(reordered).toBe(true);
  });

  it('uses the question time limit when it has one, otherwise the default', () => {
    const own = new QuizManager(makeQuestions(1, { timeLimit: 8 }), {
      rng: createRng(1),
      shuffleAnswers: false,
      defaultTimeLimitSec: 15,
    });
    expect(own.next().timeLimitMs).toBe(8000);
    expect(quizOf(1).next().timeLimitMs).toBe(15_000);
  });
});
