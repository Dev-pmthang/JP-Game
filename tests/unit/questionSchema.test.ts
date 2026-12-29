import { describe, expect, it } from 'vitest';
import { isPlayable, QuestionSchema, QuestionSetSchema } from '../../src/core/schemas/question';
import { validate } from '../../src/core/schemas/validate';

function validQuestion(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 'N5_001',
    level: 'N5',
    category: 'grammar',
    question: '私は毎日学校___行きます。',
    answers: [
      { id: 'A', text: 'に' },
      { id: 'B', text: 'を' },
      { id: 'C', text: 'で' },
      { id: 'D', text: 'が' },
    ],
    correctAnswer: 'A',
    ...overrides,
  };
}

function problemsOf(data: unknown): string[] {
  const result = validate(QuestionSchema, data);
  return result.ok ? [] : result.problems;
}

describe('question validation', () => {
  it('accepts a complete question and fills in defaults', () => {
    const result = validate(QuestionSchema, validQuestion());
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.difficulty).toBe(1);
    expect(result.data.status).toBe('ready');
    expect(result.data.furigana).toBe('');
    expect(isPlayable(result.data)).toBe(true);
  });

  it('keeps Japanese text exactly as written', () => {
    const text = '「今日」は どう 読みますか。ｶﾀｶﾅ・カタカナ・ひらがな';
    const result = validate(QuestionSchema, validQuestion({ question: text }));
    expect(result.ok && result.data.question).toBe(text);
  });

  it('accepts a translation as a plain string or as a language map', () => {
    expect(problemsOf(validQuestion({ translation: 'I go to school every day.' }))).toEqual([]);
    expect(problemsOf(validQuestion({ translation: { vi: 'Tôi đi học mỗi ngày.', en: 'I go to school.' } }))).toEqual([]);
  });

  const fourAnswers = validQuestion().answers as unknown[];

  it.each([
    ['three choices', { answers: fourAnswers.slice(0, 3) }],
    ['five choices', { answers: [...fourAnswers, { id: 'D', text: 'へ' }] }],
  ])('rejects %s', (_label, overrides) => {
    expect(problemsOf(validQuestion(overrides)).join(' ')).toContain('exactly four choices');
  });

  it('rejects duplicate answer IDs', () => {
    const answers = [
      { id: 'A', text: 'に' },
      { id: 'A', text: 'を' },
      { id: 'C', text: 'で' },
      { id: 'D', text: 'が' },
    ];
    expect(problemsOf(validQuestion({ answers })).join(' ')).toContain('Duplicate answer ID');
  });

  it('rejects an answer ID outside A–D', () => {
    const answers = [
      { id: 'A', text: 'に' },
      { id: 'B', text: 'を' },
      { id: 'C', text: 'で' },
      { id: 'E', text: 'が' },
    ];
    expect(problemsOf(validQuestion({ answers })).length).toBeGreaterThan(0);
  });

  it('rejects an empty or whitespace-only answer', () => {
    const answers = [
      { id: 'A', text: 'に' },
      { id: 'B', text: '   ' },
      { id: 'C', text: 'で' },
      { id: 'D', text: 'が' },
    ];
    expect(problemsOf(validQuestion({ answers })).join(' ')).toContain('answers.1.text');
  });

  it('rejects a missing correct answer on a ready question', () => {
    expect(problemsOf(validQuestion({ correctAnswer: undefined })).join(' ')).toContain('Missing correct answer');
  });

  it('rejects a correct answer that is not one of the choices', () => {
    expect(problemsOf(validQuestion({ correctAnswer: 'E' })).length).toBeGreaterThan(0);
  });

  it('stores a question without an answer key only when flagged for review, and never plays it', () => {
    const result = validate(QuestionSchema, validQuestion({ correctAnswer: undefined, status: 'needs_review' }));
    expect(result.ok).toBe(true);
    if (result.ok) expect(isPlayable(result.data)).toBe(false);
  });

  it.each([['has space'], ['日本語'], ['']])('rejects the invalid ID %j', (id) => {
    expect(problemsOf(validQuestion({ id })).join(' ')).toContain('id');
  });

  it('rejects an empty prompt, an unknown category and an out-of-range difficulty', () => {
    expect(problemsOf(validQuestion({ question: '  ' })).length).toBeGreaterThan(0);
    expect(problemsOf(validQuestion({ category: 'history' })).length).toBeGreaterThan(0);
    expect(problemsOf(validQuestion({ difficulty: 6 })).length).toBeGreaterThan(0);
    expect(problemsOf(validQuestion({ timeLimit: 0 })).length).toBeGreaterThan(0);
  });
});

describe('question pack validation', () => {
  const pack = (questions: unknown[]) => ({
    schemaVersion: 1,
    id: 'pack_test',
    name: 'Test',
    level: 'N5',
    questions,
  });

  it('accepts a pack of valid questions', () => {
    expect(validate(QuestionSetSchema, pack([validQuestion(), validQuestion({ id: 'N5_002' })])).ok).toBe(true);
  });

  it('rejects duplicate question IDs and names the offender', () => {
    const result = validate(QuestionSetSchema, pack([validQuestion(), validQuestion()]));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.problems.join(' ')).toContain('Duplicate question ID "N5_001"');
  });

  it('reports which question is malformed', () => {
    const result = validate(QuestionSetSchema, pack([validQuestion(), validQuestion({ id: 'N5_002', question: '' })]));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.problems.join(' ')).toContain('questions.1.question');
  });
});
