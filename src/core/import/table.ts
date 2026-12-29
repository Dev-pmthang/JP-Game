import { ANSWER_IDS, type QuestionSet } from '../schemas/question';
import type { LocalizedText } from '../schemas/localized';
import { emptyDraft, ImportError, type DraftQuestion, type ImportNotice } from './types';

/** The columns of an exported table, in order. This is also the template. */
export const TABLE_COLUMNS = [
  'id',
  'level',
  'category',
  'question',
  'furigana',
  'answerA',
  'answerB',
  'answerC',
  'answerD',
  'correctAnswer',
  'translation',
  'translation_vi',
  'translation_en',
  'explanation',
  'explanation_vi',
  'explanation_en',
  'difficulty',
  'timeLimit',
  'tags',
] as const;
export type TableColumn = (typeof TABLE_COLUMNS)[number] | 'correctOptionIndex';

const plain = (text: string): string =>
  text
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[\s_\-.:()[\]]/g, '');

/** Other header texts that are accepted for each column. */
const HEADER_NAMES: Record<TableColumn, string[]> = {
  id: ['id', 'questionid', 'ma', 'macauhoi'],
  level: ['level', 'capdo', 'trinhdo', 'レベル'],
  category: ['category', 'loai', 'danhmuc', 'type', 'カテゴリ', '分野'],
  question: ['question', 'prompt', 'cauhoi', '問題', '質問'],
  furigana: ['furigana', 'ふりがな', 'フリガナ'],
  answerA: ['answera', 'optiona', 'choicea', 'a', 'dapana', 'luachona', 'answer1', 'option1', 'choice1'],
  answerB: ['answerb', 'optionb', 'choiceb', 'b', 'dapanb', 'luachonb', 'answer2', 'option2', 'choice2'],
  answerC: ['answerc', 'optionc', 'choicec', 'c', 'dapanc', 'luachonc', 'answer3', 'option3', 'choice3'],
  answerD: ['answerd', 'optiond', 'choiced', 'd', 'dapand', 'luachond', 'answer4', 'option4', 'choice4'],
  correctAnswer: ['correctanswer', 'correct', 'answer', 'key', 'dapan', 'dapandung', '正解', '答え'],
  correctOptionIndex: ['correctoptionindex', 'correctindex'],
  translation: ['translation', 'meaning', 'nghia', 'dich', '意味', '訳'],
  translation_vi: ['translationvi', 'meaningvi', 'nghiavi'],
  translation_en: ['translationen', 'meaningen', 'nghiaen'],
  explanation: ['explanation', 'giaithich', '解説', '説明'],
  explanation_vi: ['explanationvi', 'giaithichvi'],
  explanation_en: ['explanationen', 'giaithichen'],
  difficulty: ['difficulty', 'dokho', '難易度'],
  timeLimit: ['timelimit', 'time', 'thoigian', '制限時間'],
  tags: ['tags', 'tag', 'nhan', 'タグ'],
};
const COLUMN_BY_HEADER = new Map<string, TableColumn>(
  (Object.keys(HEADER_NAMES) as TableColumn[]).flatMap((column) =>
    HEADER_NAMES[column].map((name) => [plain(name), column] as const),
  ),
);
const REQUIRED: TableColumn[] = ['question', 'answerA', 'answerB', 'answerC', 'answerD'];

function localized(plainText: string, vi: string, en: string): LocalizedText {
  if (vi === '' && en === '') return plainText;
  const text: Record<string, string> = {};
  if (vi !== '') text.vi = vi;
  if (en !== '') text.en = en;
  // A plain column next to language columns has no language to go under; Vietnamese is the game's default.
  if (plainText !== '' && vi === '') text.vi = plainText;
  return text;
}

/**
 * Turns the rows of a CSV file or a spreadsheet into drafts. The first row
 * that is not empty is the header. `firstRowNumber` is the number of rows[0]
 * as the player sees it in their editor.
 */
export function draftsFromTable(
  rows: readonly (readonly string[])[],
  firstRowNumber = 1,
): { drafts: DraftQuestion[]; notices: ImportNotice[] } {
  const isEmpty = (row: readonly string[]): boolean => row.every((cell) => cell.trim() === '');
  const headerIndex = rows.findIndex((row) => !isEmpty(row));
  const header = rows[headerIndex];
  if (!header) throw new ImportError('noQuestions');

  const columnAt = new Map<TableColumn, number>();
  const ignored: string[] = [];
  header.forEach((cell, index) => {
    const name = cell.trim();
    if (name === '') return;
    const column = COLUMN_BY_HEADER.get(plain(name));
    // The first column with a given meaning is used; a repeat is reported, not merged.
    if (column && !columnAt.has(column)) columnAt.set(column, index);
    else ignored.push(name);
  });

  const missing = REQUIRED.filter((column) => !columnAt.has(column));
  if (missing.length > 0) throw new ImportError('missingColumns', { columns: missing.join(', ') });

  const notices: ImportNotice[] = [];
  if (ignored.length > 0) notices.push({ code: 'ignoredColumns', values: { columns: ignored.join(', ') } });

  const drafts: DraftQuestion[] = [];
  rows.slice(headerIndex + 1).forEach((row, offset) => {
    if (isEmpty(row)) return;
    const cell = (column: TableColumn): string => {
      const index = columnAt.get(column);
      return index === undefined ? '' : (row[index] ?? '').trim();
    };
    const draft = emptyDraft(drafts.length + 1, { kind: 'row', index: firstRowNumber + headerIndex + 1 + offset });

    draft.id = cell('id');
    draft.level = cell('level');
    draft.category = cell('category');
    draft.question = cell('question');
    draft.furigana = cell('furigana');
    draft.answers = [cell('answerA'), cell('answerB'), cell('answerC'), cell('answerD')];
    draft.translation = localized(cell('translation'), cell('translation_vi'), cell('translation_en'));
    draft.explanation = localized(cell('explanation'), cell('explanation_vi'), cell('explanation_en'));
    draft.difficulty = cell('difficulty');
    draft.timeLimit = cell('timeLimit');
    draft.tags = cell('tags');

    // A letter says which choice is right. An index does too, but only as 0–3:
    // any other number is kept as written and reported, never interpreted.
    const letter = cell('correctAnswer');
    const indexText = cell('correctOptionIndex');
    const fromIndex = /^[0-3]$/.test(indexText) ? ANSWER_IDS[Number(indexText)] : indexText;
    if (letter !== '' && fromIndex !== undefined && fromIndex !== '' && letter.toUpperCase() !== fromIndex.toUpperCase()) {
      draft.notes.push({ code: 'conflictingAnswerKey' });
    } else {
      draft.correctAnswer = letter !== '' ? letter : (fromIndex ?? '');
    }
    drafts.push(draft);
  });

  if (drafts.length === 0) throw new ImportError('noQuestions');
  return { drafts, notices };
}

const part = (text: LocalizedText | undefined, language: string): string =>
  text !== undefined && typeof text !== 'string' ? (text[language] ?? '') : '';
const whole = (text: LocalizedText | undefined): string => (typeof text === 'string' ? text : '');

/**
 * A pack as rows for CSV or a spreadsheet, header first. Only Vietnamese and
 * English texts fit in a table; JSON keeps every language.
 */
export function packToTable(pack: QuestionSet): string[][] {
  const rows = pack.questions.map((question) => {
    const answer = (id: string): string => question.answers.find((candidate) => candidate.id === id)?.text ?? '';
    const cells: Record<(typeof TABLE_COLUMNS)[number], string> = {
      id: question.id,
      level: question.level,
      category: question.category,
      question: question.question,
      furigana: question.furigana,
      answerA: answer('A'),
      answerB: answer('B'),
      answerC: answer('C'),
      answerD: answer('D'),
      correctAnswer: question.correctAnswer ?? '',
      translation: whole(question.translation),
      translation_vi: part(question.translation, 'vi'),
      translation_en: part(question.translation, 'en'),
      explanation: whole(question.explanation),
      explanation_vi: part(question.explanation, 'vi'),
      explanation_en: part(question.explanation, 'en'),
      difficulty: String(question.difficulty),
      timeLimit: question.timeLimit === undefined ? '' : String(question.timeLimit),
      tags: question.tags.join(', '),
    };
    return TABLE_COLUMNS.map((column) => cells[column]);
  });
  return [[...TABLE_COLUMNS], ...rows];
}
