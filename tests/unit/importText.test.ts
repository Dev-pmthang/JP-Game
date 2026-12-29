import { describe, expect, it } from 'vitest';
import { isQuestionStart, parseQuestionText, startsWithLabel } from '../../src/core/import/textGrammar';
import { ImportError } from '../../src/core/import/types';

const parse = (text: string) => parseQuestionText(text.split('\n'));
const noteCodes = (draft: { notes: { code: string }[] }) => draft.notes.map((note) => note.code);

describe('reading questions from document text', () => {
  it('reads numbered questions, lettered choices, an inline answer and an explanation', () => {
    const { drafts, notices } = parse(`Bài kiểm tra N5

1. 「ねこ」の いみは どれですか。
A. con chó
B. con mèo
C. con chim
D. con cá
Đáp án: B
Giải thích: ねこ là con mèo.
Nghĩa: "ねこ" nghĩa là gì?`);

    expect(drafts).toHaveLength(1);
    expect(drafts[0]).toMatchObject({
      origin: { kind: 'question', index: 1 },
      id: '',
      question: '「ねこ」の いみは どれですか。',
      answers: ['con chó', 'con mèo', 'con chim', 'con cá'],
      extraAnswers: [],
      correctAnswer: 'B',
      explanation: 'ねこ là con mèo.',
      translation: '"ねこ" nghĩa là gì?',
      notes: [],
    });
    expect(notices).toEqual([
      { code: 'extractedText' },
      { code: 'linesIgnored', values: { count: 1, sample: 'Bài kiểm tra N5' } },
    ]);
  });

  it('never invents an answer: a question without one comes out without one', () => {
    const { drafts } = parse('1. みず\nA. nước\nB. lửa\nC. cây\nD. đất');
    expect(drafts[0]?.correctAnswer).toBe('');
    expect(drafts[0]?.notes).toEqual([]);
  });

  it.each([
    ['問1 これは なんですか。', 1],
    ['問題 2：これは なんですか。', 2],
    ['第3問 これは なんですか。', 3],
    ['Câu 4: これは なんですか。', 4],
    ['Câu hỏi 5. これは なんですか。', 5],
    ['Q6) これは なんですか。', 6],
    ['Question 7. これは なんですか。', 7],
    ['(8) これは なんですか。', 8],
    ['９．これは なんですか。', 9],
    ['10、これは なんですか。', 10],
  ])('recognises the question marker in "%s"', (line, number) => {
    const { drafts } = parse(`${line}\nA. a\nB. b\nC. c\nD. d`);
    expect(drafts).toHaveLength(1);
    expect(drafts[0]?.origin).toEqual({ kind: 'question', index: number });
    expect(drafts[0]?.question).toBe('これは なんですか。');
  });

  it('does not take a decimal number for a question', () => {
    const { drafts } = parse('1. えきまで\n1.5 キロ あります。\nA. a\nB. b\nC. c\nD. d');
    expect(drafts).toHaveLength(1);
    expect(drafts[0]?.question).toBe('えきまで 1.5 キロ あります。');
  });

  it('reads several choices from one line, in half-width and full-width forms', () => {
    const { drafts } = parse('1. がっこう（　）いきます。\nＡ．を　Ｂ．に　Ｃ．が　Ｄ．で\n2. みず\na) nước b) lửa\nc) cây d) đất\nAnswer: c');
    expect(drafts[0]?.answers).toEqual(['を', 'に', 'が', 'で']);
    expect(drafts[1]?.answers).toEqual(['nước', 'lửa', 'cây', 'đất']);
    expect(drafts[1]?.correctAnswer).toBe('C');
  });

  it('reads circled choices, and a circled or numeric answer that refers to them', () => {
    const { drafts } = parse('問1 やま\n① かわ ② やま ③ うみ ④ そら\n正解：②\n問2 かわ\n①かわ\n②やま\n③うみ\n④そら\n答え: 1');
    expect(drafts[0]?.answers).toEqual(['かわ', 'やま', 'うみ', 'そら']);
    expect(drafts[0]?.correctAnswer).toBe('B');
    expect(drafts[1]?.correctAnswer).toBe('A');
  });

  it('keeps an answer that does not match the labels as written, instead of interpreting it', () => {
    const { drafts } = parse('1. みず\nA. nước\nB. lửa\nC. cây\nD. đất\nĐáp án: 2\n2. ひ\n① nước ② lửa ③ cây ④ đất\nĐáp án: B');
    // "2" could be the second choice or a 0-based index; "B" has no meaning for numbered choices.
    expect(drafts[0]?.correctAnswer).toBe('2');
    expect(drafts[1]?.correctAnswer).toBe('B');
  });

  it('applies an answer-key section at the end, in several notations', () => {
    const { drafts, notices } = parse(`1. q1
A. a  B. b  C. c  D. d
2. q2
A. a  B. b  C. c  D. d
3. q3
A. a  B. b  C. c  D. d
4. q4
A. a  B. b  C. c  D. d
ĐÁP ÁN
1. A  2-B, 3:C
(4) d`);
    expect(drafts.map((draft) => draft.correctAnswer)).toEqual(['A', 'B', 'C', 'D']);
    expect(notices).toEqual([{ code: 'extractedText' }]);
  });

  it('accepts the heading and its entries on one line, and the answer word without a colon', () => {
    const { drafts } = parse('1. q1\nA. a  B. b  C. c  D. d\n2. q2\nA. a  B. b  C. c  D. d\nĐáp án D\nAnswer key: 1B');
    expect(drafts.map((draft) => draft.correctAnswer)).toEqual(['B', 'D']);
  });

  it('gives no answer when two stated answers disagree', () => {
    const { drafts } = parse('1. q1\nA. a  B. b  C. c  D. d\nĐáp án: B\n2. q2\nA. a  B. b  C. c  D. d\n解答\n1. C\n2. A 2. D');
    expect(drafts[0]?.correctAnswer).toBe('');
    expect(noteCodes(drafts[0] ?? { notes: [] })).toEqual(['conflictingAnswerKey']);
    expect(drafts[1]?.correctAnswer).toBe('');
    expect(noteCodes(drafts[1] ?? { notes: [] })).toEqual(['conflictingAnswerKey']);
  });

  it('accepts the same answer stated twice', () => {
    const { drafts } = parse('1. q1\nA. a  B. b  C. c  D. d\nĐáp án: B\nĐáp án\n1. B');
    expect(drafts[0]?.correctAnswer).toBe('B');
    expect(drafts[0]?.notes).toEqual([]);
  });

  it('does not apply the answer-key section to questions that share a number', () => {
    const { drafts } = parse('1. first\nA. a  B. b  C. c  D. d\n1. second\nA. a  B. b  C. c  D. d\nĐáp án\n1. B');
    expect(drafts.map((draft) => draft.correctAnswer)).toEqual(['', '']);
    expect(drafts.map(noteCodes)).toEqual([['ambiguousNumber'], ['ambiguousNumber']]);
  });

  it('reports answer-key entries that belong to no question, and text that was not used', () => {
    const { notices } = parse('1. q1\nA. a  B. b  C. c  D. d\nĐáp án\n1. A  7. C  9. D\nChúc các bạn làm bài tốt');
    expect(notices).toContainEqual({ code: 'unmatchedKeys', values: { numbers: '7, 9' } });
    expect(notices).toContainEqual({ code: 'linesIgnored', values: { count: 1, sample: 'Chúc các bạn làm bài tốt' } });
  });

  it('reports an answer line it cannot read instead of guessing', () => {
    const { drafts } = parse('1. q1\nA. a\nB. b\nC. c\nD. d\nĐáp án: B hoặc C');
    expect(drafts[0]?.correctAnswer).toBe('');
    expect(drafts[0]?.answers[3]).toBe('d');
    expect(drafts[0]?.notes).toEqual([{ code: 'answerKeyUnreadable', values: { text: 'B hoặc C' } }]);
  });

  it('sets a fifth choice aside and keeps an answer that points at it', () => {
    const { drafts } = parse('1. q1\nA. a\nB. b\nC. c\nD. d\nE. e\nĐáp án: E');
    expect(drafts[0]?.answers).toEqual(['a', 'b', 'c', 'd']);
    expect(drafts[0]?.extraAnswers).toEqual(['e']);
    expect(drafts[0]?.correctAnswer).toBe('E');
  });

  it('drops the answer when the labels are not A, B, C, D in order', () => {
    // A dialogue whose lines start with A: and B: is read as two extra choices.
    const { drafts } = parse('1. かいわ\nA：「どこへ いきますか。」\nB：「がっこうへ（　）。」\nA. いきます\nB. きます\nC. かえります\nD. あります\nĐáp án: A');
    expect(drafts[0]?.answers).toEqual(['「どこへ いきますか。」', '「がっこうへ（　）。」', 'いきます', 'きます']);
    expect(drafts[0]?.extraAnswers).toEqual(['かえります', 'あります']);
    expect(drafts[0]?.correctAnswer).toBe('');
    expect(noteCodes(drafts[0] ?? { notes: [] })).toEqual(['irregularOptionLabels']);
  });

  it('does not read emphasis as an answer', () => {
    const { drafts } = parse('1. q1\nA. a\n*B. b\nC. c\nD. d\n2. q2\nA. a\nB. b ✓\nC. c\nD. d (đúng)');
    expect(drafts[0]?.correctAnswer).toBe('');
    // The starred line is not a choice line at all, so the record is visibly incomplete.
    expect(drafts[0]?.answers).toEqual(['a *B. b', 'c', 'd', '']);
    expect(drafts[1]?.correctAnswer).toBe('');
    expect(drafts[1]?.answers).toEqual(['a', 'b ✓', 'c', 'd (đúng)']);
  });

  it('joins wrapped lines: without a space inside Japanese, with one elsewhere', () => {
    const { drafts } = parse('1. きのう ともだちと えいがを\nみに いきました。\nA. một câu trả lời rất\ndài\nB. b\nC. c\nD. 日本語の\nことば\nGiải thích: dòng một\ndòng hai\nA. vẫn là giải thích');
    expect(drafts[0]?.question).toBe('きのう ともだちと えいがをみに いきました。');
    expect(drafts[0]?.answers).toEqual(['một câu trả lời rất dài', 'b', 'c', '日本語のことば']);
    expect(drafts[0]?.explanation).toBe('dòng một dòng hai A. vẫn là giải thích');
  });

  it('refuses text that contains no question', () => {
    expect(() => parse('Chỉ là một đoạn văn.\nKhông có câu hỏi nào.')).toThrowError(ImportError);
    try {
      parse('');
    } catch (cause) {
      expect((cause as ImportError).code).toBe('noQuestions');
    }
  });

  it('exposes the two tests the Word reader needs', () => {
    expect(isQuestionStart('  3. なに')).toBe(true);
    expect(isQuestionStart('問3 なに')).toBe(true);
    expect(isQuestionStart('なに 3.')).toBe(false);
    expect(startsWithLabel('B) b')).toBe(true);
    expect(startsWithLabel('② b')).toBe(true);
    expect(startsWithLabel('Banana')).toBe(false);
  });
});
