import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { detectFormat } from '../../src/core/import/format';
import { draftsFromJson, draftsFromPack, packToJson } from '../../src/core/import/jsonPack';
import { draftsFromTable, packToTable, TABLE_COLUMNS } from '../../src/core/import/table';
import { emptyDraft, ImportError, MAX_IMPORT_BYTES, type DraftQuestion } from '../../src/core/import/types';
import {
  buildPack,
  checkPackDetails,
  countChecks,
  readCategory,
  readLevel,
  validateDrafts,
  type PackDetails,
} from '../../src/core/import/validate';
import { QuestionSetSchema } from '../../src/core/schemas/question';

const bundled = QuestionSetSchema.parse(
  JSON.parse(readFileSync(resolve(import.meta.dirname, '../../public/question-packs/n5-starter.json'), 'utf8')),
);

const context = { packId: 'mine', otherIds: new Map<string, string>() };
const details: PackDetails = { id: 'mine', name: 'My pack', level: 'N5', defaultCategory: 'other', source: 'test.csv' };

function draft(overrides: Partial<DraftQuestion> = {}, key = 1): DraftQuestion {
  return {
    ...emptyDraft(key, { kind: 'row', index: key + 1 }),
    question: 'みず',
    answers: ['nước', 'lửa', 'cây', 'đất'],
    correctAnswer: 'A',
    ...overrides,
  };
}
const codeOf = (error: unknown): string => (error instanceof ImportError ? error.code : `not an ImportError: ${String(error)}`);
const failure = (run: () => unknown): string => {
  try {
    run();
  } catch (cause) {
    return codeOf(cause);
  }
  return 'did not throw';
};

describe('validating imported records', () => {
  it('accepts a complete record and one that only lacks an answer', () => {
    const checks = validateDrafts([draft(), draft({ correctAnswer: '' }, 2)], context);
    expect(checks.map((check) => check.status)).toEqual(['ready', 'needsReview']);
    expect(checks.every((check) => check.issues.length === 0)).toBe(true);
    expect(countChecks(checks)).toEqual({ ready: 1, needsReview: 1, invalid: 0 });
  });

  it.each([
    [{ question: '   ' }, 'question', 'questionMissing'],
    [{ answers: ['a', '', 'c', 'd'] }, 'answerB', 'answerMissing'],
    [{ answers: ['a', 'b', 'c', ' '] }, 'answerD', 'answerMissing'],
    [{ answers: ['a', 'b', 'a', 'd'] }, 'answers', 'answersRepeated'],
    [{ extraAnswers: ['e'] }, 'answers', 'extraAnswers'],
    [{ correctAnswer: 'E' }, 'correctAnswer', 'correctAnswerInvalid'],
    [{ correctAnswer: '2' }, 'correctAnswer', 'correctAnswerInvalid'],
    [{ correctAnswer: 'con mèo' }, 'correctAnswer', 'correctAnswerInvalid'],
    [{ id: 'has space' }, 'id', 'idInvalid'],
    [{ id: 'câu-1' }, 'id', 'idInvalid'],
    [{ level: 'N6' }, 'level', 'levelUnsupported'],
    [{ level: 'beginner' }, 'level', 'levelUnsupported'],
    [{ category: 'maths' }, 'category', 'categoryUnsupported'],
    [{ difficulty: '0' }, 'difficulty', 'difficultyInvalid'],
    [{ difficulty: '2.5' }, 'difficulty', 'difficultyInvalid'],
    [{ difficulty: 'hard' }, 'difficulty', 'difficultyInvalid'],
    [{ timeLimit: '-5' }, 'timeLimit', 'timeLimitInvalid'],
    [{ timeLimit: 'soon' }, 'timeLimit', 'timeLimitInvalid'],
  ] as const)('rejects %j', (overrides, field, code) => {
    const [check] = validateDrafts([draft(overrides as Partial<DraftQuestion>)], context);
    expect(check?.status).toBe('invalid');
    expect(check?.issues).toEqual([{ field, code }]);
  });

  it('lists every problem of a record, not just the first', () => {
    const [check] = validateDrafts([draft({ question: '', answers: ['', '', 'c', 'd'], correctAnswer: 'Z' })], context);
    expect(check?.issues.map((issue) => issue.code)).toEqual(['questionMissing', 'answerMissing', 'answerMissing', 'correctAnswerInvalid']);
  });

  it('flags every record that shares an ID', () => {
    const checks = validateDrafts([draft({ id: 'q1' }, 1), draft({ id: 'q2' }, 2), draft({ id: 'q1' }, 3)], context);
    expect(checks.map((check) => check.issues)).toEqual([[{ field: 'id', code: 'idDuplicate' }], [], [{ field: 'id', code: 'idDuplicate' }]]);
  });

  it('generates IDs for records without one, never reusing an ID that exists', () => {
    const otherIds = new Map([['mine-002', 'Another pack']]);
    const checks = validateDrafts([draft({ id: '' }, 1), draft({ id: 'mine-001' }, 2), draft({ id: '' }, 3)], { packId: 'mine', otherIds });
    expect(checks.map((check) => check.id)).toEqual(['mine-003', 'mine-001', 'mine-004']);
    expect(checks.every((check) => check.status === 'ready')).toBe(true);
  });

  it('points out an ID that another pack already uses, without rejecting it', () => {
    const [check] = validateDrafts([draft({ id: 'n5-001' })], { packId: 'mine', otherIds: new Map([['n5-001', 'N5 starter']]) });
    expect(check).toMatchObject({ status: 'ready', sharedWith: 'N5 starter' });
  });

  it('reads levels and categories in the forms people write them', () => {
    expect(readLevel(' n5 ')).toBe('N5');
    expect(readLevel('Ｎ３')).toBe('N3');
    expect(readLevel('5')).toBeUndefined();
    expect(readCategory('Grammar')).toBe('grammar');
    expect(readCategory('Ngữ pháp')).toBe('grammar');
    expect(readCategory('từ vựng')).toBe('vocabulary');
    expect(readCategory('漢字')).toBe('kanji');
    expect(readCategory('Đọc hiểu')).toBe('reading');
    expect(readCategory('聴解')).toBe('listening');
    expect(readCategory('Khác')).toBe('other');
    expect(readCategory('thể thao')).toBeUndefined();
  });
});

describe('building the pack to save', () => {
  it('fills in the pack level, the default category and generated IDs, and marks unanswered questions', () => {
    const drafts = [
      draft({ id: 'q1', level: 'n4', category: 'Ngữ pháp', tags: 'a; b, a', difficulty: '3', timeLimit: '12,5', explanation: { vi: ' vì thế ', en: '' } }),
      draft({ correctAnswer: '', notes: [{ code: 'conflictingAnswerKey' }] }, 2),
    ];
    const pack = buildPack(details, drafts, validateDrafts(drafts, context), '2026-12-29T10:00:00.000Z');

    expect(pack).toMatchObject({ schemaVersion: 1, id: 'mine', name: 'My pack', level: 'N5', source: 'test.csv', createdAt: '2026-12-29T10:00:00.000Z', updatedAt: '2026-12-29T10:00:00.000Z' });
    expect(pack.questions[0]).toEqual({
      id: 'q1',
      level: 'N4',
      category: 'grammar',
      question: 'みず',
      furigana: '',
      answers: [
        { id: 'A', text: 'nước' },
        { id: 'B', text: 'lửa' },
        { id: 'C', text: 'cây' },
        { id: 'D', text: 'đất' },
      ],
      correctAnswer: 'A',
      explanation: { vi: 'vì thế' },
      difficulty: 3,
      timeLimit: 12.5,
      tags: ['a', 'b'],
      status: 'ready',
      reviewNotes: [],
    });
    expect(pack.questions[1]).toMatchObject({ id: 'mine-001', level: 'N5', category: 'other', status: 'needs_review', reviewNotes: ['noAnswerKey', 'conflictingAnswerKey'] });
    expect(pack.questions[1]).not.toHaveProperty('correctAnswer');
  });

  it('refuses to build a pack from an invalid record', () => {
    const drafts = [draft({ question: '' })];
    expect(() => buildPack(details, drafts, validateDrafts(drafts, context), 'now')).toThrow(/not valid/);
  });

  it('checks the pack details', () => {
    const reserved = new Set(['pack_n5_starter']);
    expect(checkPackDetails(details, reserved)).toEqual([]);
    expect(checkPackDetails({ ...details, id: 'my pack' }, reserved)).toEqual(['idInvalid']);
    expect(checkPackDetails({ ...details, id: 'pack_n5_starter' }, reserved)).toEqual(['idReserved']);
    expect(checkPackDetails({ ...details, name: '  ', level: 'N9' }, reserved)).toEqual(['nameMissing', 'levelUnsupported']);
    expect(checkPackDetails({ ...details, name: { vi: '', en: '' } }, reserved)).toEqual(['nameMissing']);
  });
});

describe('tables (CSV and spreadsheets)', () => {
  const header = ['id', 'question', 'answerA', 'answerB', 'answerC', 'answerD', 'correctAnswer'];

  it('reads rows under the template header, keeping the row numbers of the file', () => {
    const { drafts, notices } = draftsFromTable([header, ['q1', 'みず', 'nước', 'lửa', 'cây', 'đất', 'a'], ['', '', '', '', '', '', ''], ['q2', ' ひ ', 'nước', 'lửa', 'cây', 'đất', '']]);
    expect(notices).toEqual([]);
    expect(drafts.map((item) => [item.origin, item.id, item.question, item.correctAnswer])).toEqual([
      [{ kind: 'row', index: 2 }, 'q1', 'みず', 'a'],
      [{ kind: 'row', index: 4 }, 'q2', 'ひ', ''],
    ]);
  });

  it('accepts Vietnamese, Japanese and specification header names, in any order', () => {
    const { drafts } = draftsFromTable([
      ['Đáp án đúng', 'Lựa chọn D', 'Lựa chọn C', 'Lựa chọn B', 'Lựa chọn A', 'Câu hỏi', 'Cấp độ', 'Loại', 'Giải thích', 'Nghĩa'],
      ['B', 'd', 'c', 'b', 'a', '問い', 'N4', 'Từ vựng', 'vì…', 'nghĩa…'],
    ]);
    expect(drafts[0]).toMatchObject({ question: '問い', answers: ['a', 'b', 'c', 'd'], correctAnswer: 'B', level: 'N4', category: 'Từ vựng', explanation: 'vì…', translation: 'nghĩa…' });

    const spec = draftsFromTable([['prompt', 'option1', 'option2', 'option3', 'option4', 'correctOptionIndex', 'meaning'], ['問い', 'a', 'b', 'c', 'd', '2', 'm']]);
    expect(spec.drafts[0]).toMatchObject({ question: '問い', answers: ['a', 'b', 'c', 'd'], correctAnswer: 'C', translation: 'm' });
  });

  it('keeps an index outside 0–3 as written, and drops an answer that contradicts itself', () => {
    const rows = [['question', 'a', 'b', 'c', 'd', 'correctOptionIndex', 'correctAnswer'], ['q', 'a', 'b', 'c', 'd', '4', ''], ['q', 'a', 'b', 'c', 'd', '1', 'C'], ['q', 'a', 'b', 'c', 'd', '1', 'b']];
    const { drafts } = draftsFromTable(rows);
    expect(drafts.map((item) => item.correctAnswer)).toEqual(['4', '', 'b']);
    expect(drafts[1]?.notes).toEqual([{ code: 'conflictingAnswerKey' }]);
    expect(validateDrafts(drafts, context).map((check) => check.status)).toEqual(['invalid', 'needsReview', 'ready']);
  });

  it('builds translations and explanations from their language columns', () => {
    const { drafts } = draftsFromTable([
      [...header, 'translation', 'translation_vi', 'translation_en', 'explanation_en'],
      ['q1', 'q', 'a', 'b', 'c', 'd', 'A', '', 'tiếng Việt', 'English', 'because'],
      ['q2', 'q', 'a', 'b', 'c', 'd', 'A', 'chung', '', '', ''],
      ['q3', 'q', 'a', 'b', 'c', 'd', 'A', 'chung', '', 'English', ''],
    ]);
    expect(drafts[0]?.translation).toEqual({ vi: 'tiếng Việt', en: 'English' });
    expect(drafts[0]?.explanation).toEqual({ en: 'because' });
    expect(drafts[1]?.translation).toBe('chung');
    expect(drafts[2]?.translation).toEqual({ vi: 'chung', en: 'English' });
  });

  it('reports columns it does not use, including a repeated one', () => {
    const { notices } = draftsFromTable([[...header, 'Ghi chú', 'question'], ['q1', 'q', 'a', 'b', 'c', 'd', 'A', 'x', 'y']]);
    expect(notices).toEqual([{ code: 'ignoredColumns', values: { columns: 'Ghi chú, question' } }]);
  });

  it('refuses a table without the required columns, naming them', () => {
    try {
      draftsFromTable([['question', 'answerA', 'answerB'], ['q', 'a', 'b']]);
      expect.unreachable();
    } catch (cause) {
      expect(codeOf(cause)).toBe('missingColumns');
      expect((cause as ImportError).values).toEqual({ columns: 'answerC, answerD' });
    }
  });

  it('refuses an empty table and a header with no rows', () => {
    expect(failure(() => draftsFromTable([]))).toBe('noQuestions');
    expect(failure(() => draftsFromTable([['', ''], ['']]))).toBe('noQuestions');
    expect(failure(() => draftsFromTable([header, ['', '', '', '', '', '', '']]))).toBe('noQuestions');
  });

  it('exports a pack and reads it back unchanged', () => {
    const rows = packToTable(bundled);
    expect(rows[0]).toEqual([...TABLE_COLUMNS]);
    expect(rows).toHaveLength(bundled.questions.length + 1);

    const { drafts, notices } = draftsFromTable(rows);
    expect(notices).toEqual([]);
    const rebuilt = buildPack({ ...details, id: bundled.id, level: bundled.level }, drafts, validateDrafts(drafts, { ...context, packId: bundled.id }), 'now');
    expect(rebuilt.questions).toEqual(bundled.questions);
  });
});

describe('JSON packs', () => {
  it('exports a pack in the documented format and reads it back unchanged', () => {
    const text = packToJson(bundled);
    expect(QuestionSetSchema.parse(JSON.parse(text))).toEqual(bundled);

    const { drafts, meta, notices } = draftsFromJson(JSON.parse(text));
    expect(notices).toEqual([]);
    expect(meta).toMatchObject({ id: bundled.id, name: bundled.name, level: bundled.level });
    const rebuilt = buildPack({ ...details, id: bundled.id, level: bundled.level }, drafts, validateDrafts(drafts, { ...context, packId: bundled.id }), 'now');
    expect(rebuilt.questions).toEqual(bundled.questions);
  });

  it("reads the specification's format, as a bare list", () => {
    const { drafts, meta } = draftsFromJson([
      { id: 'v1', level: 'N5', category: 'vocabulary', prompt: 'ねこ', meaning: 'cat?', options: ['dog', 'cat', 'bird', 'fish'], correctOptionIndex: 1, explanation: 'ねこ = cat', tags: ['animals', 'n5'] },
      { id: 'v2', level: 'N5', category: 'kanji', prompt: '水', options: ['みず', 'ひ', 'き', 'つち'] },
    ]);
    expect(meta).toEqual({});
    expect(drafts[0]).toMatchObject({ origin: { kind: 'record', index: 1 }, id: 'v1', question: 'ねこ', translation: 'cat?', answers: ['dog', 'cat', 'bird', 'fish'], correctAnswer: 'B', explanation: 'ねこ = cat', tags: 'animals, n5' });
    expect(drafts[1]?.correctAnswer).toBe('');
    expect(validateDrafts(drafts, context).map((check) => check.status)).toEqual(['ready', 'needsReview']);
  });

  it('keeps an index outside 0–3 visible, and drops contradicting answers', () => {
    const { drafts } = draftsFromJson([
      { prompt: 'q', options: ['a', 'b', 'c', 'd'], correctOptionIndex: 4 },
      { prompt: 'q', options: ['a', 'b', 'c', 'd'], correctOptionIndex: 1.5 },
      { prompt: 'q', options: ['a', 'b', 'c', 'd'], correctOptionIndex: 0, correctAnswer: 'B' },
      { prompt: 'q', options: ['a', 'b', 'c', 'd'], correctOptionIndex: 1, correctAnswer: 'b' },
    ]);
    expect(drafts.map((item) => item.correctAnswer)).toEqual(['4', '1.5', '', 'b']);
    expect(drafts[2]?.notes).toEqual([{ code: 'conflictingAnswerKey' }]);
    expect(validateDrafts(drafts, context).map((check) => check.status)).toEqual(['invalid', 'invalid', 'needsReview', 'ready']);
  });

  it('turns unusable records into drafts that validation rejects', () => {
    const { drafts } = draftsFromJson({ questions: ['just text', null, { question: 'q', answers: ['a', 'b'] }, { question: 'q', options: ['a', 'b', 'c', 'd', 'e', 'f'], correctAnswer: 'A' }] });
    expect(drafts[0]?.notes).toEqual([{ code: 'notARecord' }]);
    expect(drafts[2]?.answers).toEqual(['a', 'b', '', '']);
    expect(drafts[3]?.extraAnswers).toEqual(['e', 'f']);
    expect(validateDrafts(drafts, context).map((check) => check.status)).toEqual(['invalid', 'invalid', 'invalid', 'invalid']);
  });

  it('does not trust an answer when the choice labels are out of order', () => {
    const { drafts } = draftsFromJson([{ question: 'q', answers: [{ id: 'B', text: 'b' }, { id: 'A', text: 'a' }, { id: 'C', text: 'c' }, { id: 'D', text: 'd' }], correctAnswer: 'A' }]);
    expect(drafts[0]?.correctAnswer).toBe('');
    expect(drafts[0]?.notes).toEqual([{ code: 'irregularOptionLabels' }]);
  });

  it('says so when a question marked for review would come back as playable', () => {
    const { notices } = draftsFromJson([{ question: 'q', answers: ['a', 'b', 'c', 'd'], correctAnswer: 'A', status: 'needs_review' }]);
    expect(notices).toEqual([{ code: 'statusRecomputed' }]);
  });

  it('refuses values that are not a pack or a list, and empty lists', () => {
    expect(failure(() => draftsFromJson({ battle: { playerHP: 1000 } }))).toBe('unreadable');
    expect(failure(() => draftsFromJson('text'))).toBe('unreadable');
    expect(failure(() => draftsFromJson(null))).toBe('unreadable');
    expect(failure(() => draftsFromJson([]))).toBe('noQuestions');
    expect(failure(() => draftsFromJson({ questions: [] }))).toBe('noQuestions');
  });

  it('turns a stored pack into drafts for editing, and back', () => {
    const drafts = draftsFromPack(bundled);
    expect(drafts[0]?.origin).toEqual({ kind: 'stored', index: 1 });
    const rebuilt = buildPack({ ...details, id: bundled.id, level: bundled.level }, drafts, validateDrafts(drafts, { ...context, packId: bundled.id }), 'now');
    expect(rebuilt.questions).toEqual(bundled.questions);
  });
});

describe('recognising the file format', () => {
  const zip = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0, 0]);
  const pdf = new TextEncoder().encode('%PDF-1.7\n');
  const ole = new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1]);
  const plainText = new TextEncoder().encode('id,question\n');

  it('goes by the extension when the content agrees', () => {
    expect(detectFormat('Pack.JSON', plainText)).toBe('json');
    expect(detectFormat('questions.csv', plainText)).toBe('csv');
    expect(detectFormat('notes.txt', plainText)).toBe('txt');
    expect(detectFormat('book.xlsx', zip)).toBe('xlsx');
    expect(detectFormat('đề thi.docx', zip)).toBe('docx');
    expect(detectFormat('test.v2.pdf', pdf)).toBe('pdf');
  });

  it.each([
    ['old.doc', ole, 'legacyDoc'],
    ['old.doc', plainText, 'legacyDoc'],
    ['old.xls', ole, 'legacyXls'],
    ['renamed.docx', ole, 'legacyDoc'],
    ['renamed.xlsx', ole, 'legacyXls'],
    ['picture.png', plainText, 'unknownFormat'],
    ['no-extension', plainText, 'unknownFormat'],
    ['no-extension', ole, 'legacyDoc'],
    ['renamed.docx', pdf, 'mismatchedFormat'],
    ['renamed.pdf', zip, 'mismatchedFormat'],
    ['renamed.csv', zip, 'mismatchedFormat'],
    ['renamed.json', pdf, 'mismatchedFormat'],
    ['empty.csv', new Uint8Array(), 'emptyFile'],
    ['huge.csv', new Uint8Array(MAX_IMPORT_BYTES + 1), 'tooLarge'],
  ] as const)('refuses %s', (name, bytes, code) => {
    expect(failure(() => detectFormat(name, bytes))).toBe(code);
  });
});
