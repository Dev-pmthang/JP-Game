import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import * as codepages from 'xlsx/dist/cpexcel.full.mjs';
import type { PickedFile } from '../../src/application/ports/QuestionFiles';
import { TABLE_COLUMNS } from '../../src/core/import/table';
import { ImportError, MAX_IMPORT_QUESTIONS, type ParsedImport } from '../../src/core/import/types';
import { buildPack, countChecks, validateDrafts } from '../../src/core/import/validate';
import { QuestionSetSchema } from '../../src/core/schemas/question';
import { parseCsv, toCsv } from '../../src/infrastructure/importers/csv';
import { linesFromHtml } from '../../src/infrastructure/importers/docx';
import { piecesToLines, restoreKanji } from '../../src/infrastructure/importers/pdf';
import { makeDocx } from '../helpers/docx';
import { fromDisk, questionFilesForTests, text } from '../helpers/questionFiles';

// The library's own encoder, used here only to produce a Shift_JIS test file.
const cptable = codepages as unknown as { utils: { encode(codepage: number, text: string): ArrayLike<number> } };
const files = questionFilesForTests();
const bundled = QuestionSetSchema.parse(JSON.parse(new TextDecoder().decode(fromDisk('public/question-packs/n5-starter.json').bytes)));

const HEADER = 'id,question,answerA,answerB,answerC,answerD,correctAnswer';
const context = { packId: 'mine', otherIds: new Map<string, string>() };
const statuses = (parsed: ParsedImport) => countChecks(validateDrafts(parsed.drafts, context));

async function failure(file: PickedFile): Promise<{ code: string; values: Record<string, string | number> }> {
  try {
    await files.read(file);
  } catch (cause) {
    if (cause instanceof ImportError) return { code: cause.code, values: cause.values };
    throw cause;
  }
  throw new Error('The file was accepted.');
}

function xlsx(sheets: Record<string, unknown[][]>): Uint8Array {
  const workbook = XLSX.utils.book_new();
  for (const [name, rows] of Object.entries(sheets)) XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(rows), name);
  return new Uint8Array(XLSX.write(workbook, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer);
}

describe('CSV files', () => {
  it('reads Japanese and Vietnamese text from UTF-8, with and without a byte-order mark', async () => {
    const csv = `${HEADER}\r\nq1,「水」の よみかたは？,みず,ひ,き,つち,A\r\nq2,"Câu có dấu phẩy, và ""ngoặc kép""","dòng một\ndòng hai",lửa,cây,đất,b\r\n`;
    for (const content of [csv, `\ufeff${csv}`]) {
      const parsed = await files.read(text('questions.csv', content));
      expect(parsed.format).toBe('csv');
      expect(parsed.notices).toEqual([]);
      expect(parsed.drafts.map((draft) => [draft.id, draft.question, draft.answers[0], draft.correctAnswer])).toEqual([
        ['q1', '「水」の よみかたは？', 'みず', 'A'],
        ['q2', 'Câu có dấu phẩy, và "ngoặc kép"', 'dòng một\ndòng hai', 'b'],
      ]);
      expect(statuses(parsed)).toEqual({ ready: 2, needsReview: 0, invalid: 0 });
    }
  });

  it('reads Shift_JIS and says that it did', async () => {
    const bytes = Uint8Array.from(cptable.utils.encode(932, `${HEADER}\r\nq1,「水」の よみかたは？,みず,ひ,き,つち,A\r\n`));
    const parsed = await files.read({ name: 'sjis.csv', bytes });
    expect(parsed.notices).toEqual([{ code: 'encoding', values: { name: 'Shift_JIS' } }]);
    expect(parsed.drafts[0]).toMatchObject({ question: '「水」の よみかたは？', answers: ['みず', 'ひ', 'き', 'つち'] });
  });

  it('reads UTF-16 with a byte-order mark, as Excel saves "Unicode text"', async () => {
    const content = `${HEADER.replaceAll(',', '\t')}\r\nq1\t水\tみず\tひ\tき\tつち\tA\r\n`;
    const bytes = new Uint8Array(2 + content.length * 2);
    bytes.set([0xff, 0xfe]);
    for (let index = 0; index < content.length; index += 1) {
      bytes[2 + index * 2] = content.charCodeAt(index) & 0xff;
      bytes[3 + index * 2] = content.charCodeAt(index) >> 8;
    }
    const parsed = await files.read({ name: 'unicode.csv', bytes });
    expect(parsed.notices).toEqual([{ code: 'encoding', values: { name: 'UTF-16' } }]);
    expect(parsed.drafts[0]?.answers).toEqual(['みず', 'ひ', 'き', 'つち']);
  });

  it('refuses bytes that are no text encoding it knows', async () => {
    const bytes = new Uint8Array([...new TextEncoder().encode(`${HEADER}\r\nq1,`), 0xff, 0xff, 0x80, 0xfd, 0xfe, 0x0a]);
    expect((await failure({ name: 'broken.csv', bytes })).code).toBe('encoding');
  });

  it('detects a semicolon separator', async () => {
    const parsed = await files.read(text('semi.csv', `${HEADER.replaceAll(',', ';')}\nq1;みず;nước;lửa;cây;đất;A\n`));
    expect(parsed.drafts[0]).toMatchObject({ id: 'q1', answers: ['nước', 'lửa', 'cây', 'đất'], correctAnswer: 'A' });
  });

  it('identifies the invalid rows of a partially valid file and keeps the valid ones', async () => {
    const parsed = await files.read(
      text('mixed.csv', `${HEADER}\nq1,みず,nước,lửa,cây,đất,A\nq2,,nước,lửa,cây,đất,A\nq1,ひ,nước,lửa,,đất,Z\nq4,き,nước,lửa,cây,đất,\n`),
    );
    const checks = validateDrafts(parsed.drafts, context);
    expect(parsed.drafts.map((draft) => draft.origin.index)).toEqual([2, 3, 4, 5]);
    expect(checks.map((check) => [check.status, check.issues.map((issue) => issue.code)])).toEqual([
      ['invalid', ['idDuplicate']],
      ['invalid', ['questionMissing']],
      ['invalid', ['idDuplicate', 'answerMissing', 'correctAnswerInvalid']],
      ['needsReview', []],
    ]);
  });

  it('refuses a malformed file, an empty file, a header alone, and a file without the needed columns', async () => {
    expect(await failure(text('quotes.csv', `${HEADER}\nq1,"never closed,a,b,c,d,A\n`))).toMatchObject({ code: 'unreadable' });
    expect((await failure({ name: 'empty.csv', bytes: new Uint8Array() })).code).toBe('emptyFile');
    expect((await failure(text('blank.csv', '\n\n  \n'))).code).toBe('noQuestions');
    expect((await failure(text('header.csv', `${HEADER}\n`))).code).toBe('noQuestions');
    expect(await failure(text('other.csv', 'name,score\nAn,10\n'))).toEqual({
      code: 'missingColumns',
      values: { columns: 'question, answerA, answerB, answerC, answerD' },
    });
  });

  it('refuses more questions than a pack may hold', async () => {
    const rows = Array.from({ length: MAX_IMPORT_QUESTIONS + 1 }, (_, index) => `q${index},q,a,b,c,d,A`).join('\n');
    expect(await failure(text('many.csv', `${HEADER}\n${rows}\n`))).toEqual({
      code: 'tooManyQuestions',
      values: { count: MAX_IMPORT_QUESTIONS + 1, max: MAX_IMPORT_QUESTIONS },
    });
  });

  it('writes formula-like cells so that a spreadsheet will not run them, and reads them back unchanged', () => {
    const rows = [['question', 'answerA'], ['=HYPERLINK("http://x")', '-ます'], ['@name', "'quoted"], ['+1', 'plain']];
    const csv = toCsv(rows);
    expect(csv.startsWith('\ufeff')).toBe(true);
    expect(csv).toContain(`"'=HYPERLINK(""http://x"")",'-ます`);
    expect(csv).toContain(`'@name,'quoted`);
    expect(parseCsv(csv.slice(1))).toEqual([...rows, ['']]);
  });
});

describe('spreadsheets', () => {
  it('reads the first sheet with content, numbers as they are displayed', async () => {
    const parsed = await files.read({
      name: 'book.xlsx',
      bytes: xlsx({
        Empty: [],
        Questions: [HEADER.split(','), ['q1', '１＋１は？', 1, 2, 3, 4, 'B'], [], ['q2', '水', 'みず', 'ひ', 'き', 'つち', null]],
        Notes: [['Ghi chú của giáo viên']],
      }),
    });
    expect(parsed.format).toBe('xlsx');
    expect(parsed.notices).toEqual([{ code: 'otherSheetsIgnored', values: { used: 'Questions', ignored: 'Notes' } }]);
    expect(parsed.drafts.map((draft) => [draft.origin.index, draft.id, draft.answers, draft.correctAnswer])).toEqual([
      [2, 'q1', ['1', '2', '3', '4'], 'B'],
      [4, 'q2', ['みず', 'ひ', 'き', 'つち'], ''],
    ]);
    expect(statuses(parsed)).toEqual({ ready: 1, needsReview: 1, invalid: 0 });
  });

  it('takes the displayed value of a formula cell, never the formula', async () => {
    const workbook = XLSX.utils.book_new();
    const sheet = XLSX.utils.aoa_to_sheet([HEADER.split(','), ['q1', 'q', 'a', 'b', 'c', 'd', 'A']]);
    sheet.C2 = { t: 's', v: 'shown', f: 'CONCATENATE("sh","own")' };
    XLSX.utils.book_append_sheet(workbook, sheet, 'S');
    const bytes = new Uint8Array(XLSX.write(workbook, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer);
    expect((await files.read({ name: 'formula.xlsx', bytes })).drafts[0]?.answers[0]).toBe('shown');
  });

  it('refuses a workbook with no content and a file that is not a workbook', async () => {
    expect((await failure({ name: 'empty.xlsx', bytes: xlsx({ Sheet1: [] }) })).code).toBe('noQuestions');
    const junk = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect((await failure({ name: 'junk.xlsx', bytes: junk })).code).toMatch(/unreadable|noQuestions/);
  });

  it('exports a pack as .xlsx and as .csv, and reads both back unchanged', async () => {
    for (const format of ['xlsx', 'csv'] as const) {
      const exported = await files.export(bundled, format);
      expect(exported.name).toBe(`${bundled.id}.${format}`);
      const bytes = typeof exported.data === 'string' ? new TextEncoder().encode(exported.data) : exported.data;
      const parsed = await files.read({ name: exported.name, bytes });
      expect(parsed.notices).toEqual([]);
      const checks = validateDrafts(parsed.drafts, { ...context, packId: bundled.id });
      const rebuilt = buildPack({ id: bundled.id, name: bundled.name, level: bundled.level, defaultCategory: 'other', source: 'x' }, parsed.drafts, checks, 'now');
      expect(rebuilt.questions).toEqual(bundled.questions);
    }
  });

  it('writes spreadsheet cells as text, so a formula-like answer stays text', async () => {
    const pack = QuestionSetSchema.parse({ ...bundled, questions: [{ ...bundled.questions[0], question: '=1+1' }] });
    const exported = await files.export(pack, 'xlsx');
    const sheet = XLSX.read(exported.data as Uint8Array, { type: 'array' }).Sheets[pack.id];
    const cell = sheet?.[`${XLSX.utils.encode_col(TABLE_COLUMNS.indexOf('question'))}2`] as { t: string; v: string; f?: string };
    expect(cell).toMatchObject({ t: 's', v: '=1+1' });
    expect(cell.f).toBeUndefined();
  });
});

describe('JSON and text files', () => {
  it('exports JSON in the documented format and reads it back', async () => {
    const exported = await files.export(bundled, 'json');
    expect(exported).toMatchObject({ name: `${bundled.id}.json`, type: 'application/json' });
    expect(QuestionSetSchema.parse(JSON.parse(exported.data as string))).toEqual(bundled);
    const parsed = await files.read(text(exported.name, exported.data as string));
    expect(parsed.format).toBe('json');
    expect(parsed.meta.id).toBe(bundled.id);
    expect(parsed.drafts).toHaveLength(bundled.questions.length);
  });

  it('refuses broken JSON and JSON that is not a question pack', async () => {
    expect((await failure(text('broken.json', '{ "questions": [ '))).code).toBe('unreadable');
    expect((await failure(text('settings.json', '{ "schemaVersion": 1, "battle": {} }'))).code).toBe('unreadable');
    expect((await failure(text('none.json', '{ "questions": [] }'))).code).toBe('noQuestions');
  });

  it('reads a plain text file in the document layout', async () => {
    const parsed = await files.read(text('quiz.txt', '1. 「山」の よみかたは？\r\nA. かわ　B. やま　C. うみ　D. そら\r\nĐáp án: B\r\n'));
    expect(parsed.format).toBe('txt');
    expect(parsed.drafts[0]).toMatchObject({ question: '「山」の よみかたは？', answers: ['かわ', 'やま', 'うみ', 'そら'], correctAnswer: 'B' });
  });
});

describe('Word documents', () => {
  it('reads typed numbers and letters', async () => {
    const bytes = await makeDocx(['Đề kiểm tra', '1. 「山」の よみかたは？', 'A. かわ', 'B. やま', 'C. うみ', 'D. そら', 'Đáp án: B', '2. 「川」の よみかたは？', 'A. かわ　B. やま　C. うみ　D. そら']);
    const parsed = await files.read({ name: 'đề.docx', bytes });
    expect(parsed.format).toBe('docx');
    expect(parsed.notices).toEqual([{ code: 'extractedText' }, { code: 'linesIgnored', values: { count: 1, sample: 'Đề kiểm tra' } }]);
    expect(parsed.drafts.map((draft) => [draft.question, draft.answers, draft.correctAnswer])).toEqual([
      ['「山」の よみかたは？', ['かわ', 'やま', 'うみ', 'そら'], 'B'],
      ['「川」の よみかたは？', ['かわ', 'やま', 'うみ', 'そら'], ''],
    ]);
    expect(statuses(parsed)).toEqual({ ready: 1, needsReview: 1, invalid: 0 });
  });

  it("rebuilds Word's automatic numbering from nested lists, and says so", async () => {
    const q = (value: string) => ({ text: value, list: { id: 1, level: 0 } });
    const choice = (value: string) => ({ text: value, list: { id: 1, level: 1 } });
    const bytes = await makeDocx([q('「山」の よみかたは？'), choice('かわ'), choice('やま'), choice('うみ'), choice('そら'), q('「川」の よみかたは？'), choice('かわ'), choice('やま'), choice('うみ'), choice('そら'), 'Đáp án', '1. B  2. A']);
    const parsed = await files.read({ name: 'auto.docx', bytes });
    expect(parsed.notices).toContainEqual({ code: 'listNumberingRebuilt' });
    expect(parsed.drafts.map((draft) => [draft.origin.index, draft.question, draft.answers, draft.correctAnswer])).toEqual([
      [1, '「山」の よみかたは？', ['かわ', 'やま', 'うみ', 'そら'], 'B'],
      [2, '「川」の よみかたは？', ['かわ', 'やま', 'うみ', 'そら'], 'A'],
    ]);
  });

  it('rebuilds lettered choices that are a list of their own after a typed question', async () => {
    const choice = (value: string, id: number) => ({ text: value, list: { id, level: 0 } });
    const bytes = await makeDocx(['1. 「山」の よみかたは？', choice('かわ', 1), choice('やま', 1), choice('うみ', 1), choice('そら', 1), '2. 「川」の よみかたは？', choice('かわ', 2), choice('やま', 2), choice('うみ', 2), choice('そら', 2)]);
    const parsed = await files.read({ name: 'lists.docx', bytes });
    expect(parsed.drafts.map((draft) => draft.answers)).toEqual([
      ['かわ', 'やま', 'うみ', 'そら'],
      ['かわ', 'やま', 'うみ', 'そら'],
    ]);
    expect(parsed.drafts.every((draft) => draft.correctAnswer === '')).toBe(true);
  });

  it('does not read bold text as the answer', async () => {
    const bytes = await makeDocx(['1. 「山」の よみかたは？', 'A. かわ', { text: 'B. やま', bold: true }, 'C. うみ', 'D. そら']);
    const parsed = await files.read({ name: 'bold.docx', bytes });
    expect(parsed.drafts[0]).toMatchObject({ answers: ['かわ', 'やま', 'うみ', 'そら'], correctAnswer: '' });
    expect(statuses(parsed)).toEqual({ ready: 0, needsReview: 1, invalid: 0 });
  });

  it('reads paragraphs inside tables and line breaks inside paragraphs', () => {
    const { lines, numberingRebuilt } = linesFromHtml(
      '<h1>Title</h1><table><tr><td><p>1. q1</p></td><td><p>A. a<br />B. b</p><p>C. c\tD. d</p></td></tr></table><p>&nbsp;</p><ul><li>loose item</li></ul>',
    );
    expect(lines).toEqual(['Title', '1. q1', 'A. a', 'B. b', 'C. c D. d', '1. loose item']);
    expect(numberingRebuilt).toBe(true);
  });

  it('refuses a document with no question, and a file that is not a Word document', async () => {
    expect((await failure({ name: 'prose.docx', bytes: await makeDocx(['Chỉ là văn bản.', 'Không có câu hỏi.']) })).code).toBe('noQuestions');
    const junk = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 9, 9, 9, 9, 9, 9, 9, 9]);
    expect((await failure({ name: 'junk.docx', bytes: junk })).code).toBe('unreadable');
  });

  it('explains that the old .doc and .xls formats are not read', async () => {
    const ole = new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
    expect((await failure({ name: 'old.doc', bytes: ole })).code).toBe('legacyDoc');
    expect((await failure({ name: 'old.xls', bytes: ole })).code).toBe('legacyXls');
    expect((await failure(text('photo.jpg', 'x'))).code).toBe('unknownFormat');
  });
});

describe('PDF files', () => {
  it('reads the selectable text of a PDF, Japanese and Vietnamese included', async () => {
    const parsed = await files.read(fromDisk('public/templates/sample-questions.pdf'));
    expect(parsed.format).toBe('pdf');
    expect(parsed.drafts.map((draft) => [draft.question, draft.answers, draft.correctAnswer])).toEqual([
      ['「ねこ」の いみは どれですか。', ['con chó', 'con mèo', 'con chim', 'con cá'], 'B'],
      // PDF.js returns the full-width space inside the brackets as an ordinary one.
      ['わたしは まいにち がっこう（ ）いきます。', ['を', 'に', 'が', 'で'], 'B'],
      ['「水」の よみかたは どれですか。', ['みず', 'ひ', 'き', 'つち'], ''],
    ]);
    // The font in this file labels 水 as the radical U+2F54; the kanji U+6C34 must come out.
    expect(parsed.drafts[2]?.question.codePointAt(1)).toBe(0x6c34);
    expect(parsed.drafts[0]?.explanation).toBe('ねこ (猫) là con mèo.');
    expect(statuses(parsed)).toEqual({ ready: 2, needsReview: 1, invalid: 0 });
  });

  it('applies an answer key that is on a later page', async () => {
    const parsed = await files.read(fromDisk('tests/fixtures/import/two-pages.pdf'));
    expect(parsed.drafts.map((draft) => [draft.question, draft.answers, draft.correctAnswer])).toEqual([
      ['「いぬ」の いみは どれですか。', ['con chó', 'con mèo', 'con chim', 'con cá'], 'A'],
      ['「山」の よみかたは どれですか。', ['かわ', 'やま', 'うみ', 'そら'], 'B'],
    ]);
  });

  it('says that a scanned PDF has no text to read, instead of importing nothing', async () => {
    expect((await failure(fromDisk('tests/fixtures/import/scanned.pdf'))).code).toBe('scannedPdf');
  });

  it('refuses a file that only claims to be a PDF', async () => {
    expect((await failure(text('broken.pdf', '%PDF-1.7\nthis is not a pdf at all\n%%EOF'))).code).toBe('unreadable');
  });

  it('orders pieces of text into lines by position', () => {
    const piece = (value: string, x: number, y: number, width = 20) => ({ text: value, x, y, width, height: 10 });
    expect(
      piecesToLines([piece('B.', 10, 80), piece('second', 34, 80.8), piece('1.', 10, 100), piece('first', 22, 99.5), piece('tail', 300, 100)]),
    ).toEqual(['1.first tail', 'B. second']);
    expect(piecesToLines([])).toEqual([]);
  });

  it('restores kanji that a PDF font labelled as radicals, and nothing else', () => {
    expect(restoreKanji('⽔と⼭と⽇')).toBe('水と山と日');
    expect([...restoreKanji('⽔')].map((character) => character.codePointAt(0))).toEqual([0x6c34]);
    const untouched = '（　）①Ａｱ㈱ ﬁ 水';
    expect(restoreKanji(untouched)).toBe(untouched);
  });
});

describe('the downloadable templates', () => {
  it.each([
    ['question-pack-template.csv', 'csv'],
    ['question-pack-template.xlsx', 'xlsx'],
    ['question-pack-example.json', 'json'],
    ['sample-questions.txt', 'txt'],
    ['sample-questions.docx', 'docx'],
    ['sample-questions.pdf', 'pdf'],
  ])('%s imports cleanly: two playable questions and one waiting for an answer', async (name, format) => {
    const parsed = await files.read(fromDisk(`public/templates/${name}`));
    expect(parsed.format).toBe(format);
    expect(parsed.drafts).toHaveLength(3);
    expect(statuses(parsed)).toEqual({ ready: 2, needsReview: 1, invalid: 0 });
    expect(parsed.drafts.map((draft) => draft.correctAnswer)).toEqual(['B', 'B', '']);
    expect(parsed.drafts[1]?.answers).toEqual(['を', 'に', 'が', 'で']);
  });

  it('the table templates have exactly the documented columns', async () => {
    const csv = parseCsv(new TextDecoder().decode(fromDisk('public/templates/question-pack-template.csv').bytes).replace(/^\ufeff/, ''));
    expect(csv[0]).toEqual([...TABLE_COLUMNS]);
  });

  it('the JSON example is a valid pack in the documented format', () => {
    const example = JSON.parse(new TextDecoder().decode(fromDisk('public/templates/question-pack-example.json').bytes)) as unknown;
    expect(QuestionSetSchema.safeParse(example).success).toBe(true);
  });
});
