import type { LocalizedText } from '../schemas/localized';
import { ANSWER_IDS, QUESTION_CATEGORIES, QuestionSetSchema, type AnswerId, type Question, type QuestionSet } from '../schemas/question';
import { SUPPORTED_LEVELS, type DraftQuestion } from './types';

export type QuestionCategory = (typeof QUESTION_CATEGORIES)[number];

export type DraftField =
  | 'id'
  | 'level'
  | 'category'
  | 'question'
  | 'answerA'
  | 'answerB'
  | 'answerC'
  | 'answerD'
  | 'answers'
  | 'correctAnswer'
  | 'difficulty'
  | 'timeLimit';

export type IssueCode =
  | 'idInvalid'
  | 'idDuplicate'
  | 'levelUnsupported'
  | 'categoryUnsupported'
  | 'questionMissing'
  | 'answerMissing'
  | 'answersRepeated'
  | 'extraAnswers'
  | 'correctAnswerInvalid'
  | 'difficultyInvalid'
  | 'timeLimitInvalid';

export interface DraftIssue {
  field: DraftField;
  code: IssueCode;
}

export interface DraftCheck {
  /** `ready`: playable. `needsReview`: valid but without an answer key. `invalid`: cannot be saved. */
  status: 'ready' | 'needsReview' | 'invalid';
  issues: DraftIssue[];
  /** The ID the question will be saved with, generated if the draft has none. */
  id: string;
  /** Name of another pack that already uses this ID, if any. Not an error: progress is shared. */
  sharedWith?: string;
}

export interface ValidationContext {
  packId: string;
  /** Question ID → name of the pack that uses it, for every other pack the player has. */
  otherIds: ReadonlyMap<string, string>;
}

const ID_PATTERN = /^[A-Za-z0-9_-]+$/;
const ANSWER_FIELDS = ['answerA', 'answerB', 'answerC', 'answerD'] as const;

const plain = (text: string): string =>
  text
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[\s_\-・]/g, '');

const CATEGORY_NAMES: Record<QuestionCategory, string[]> = {
  grammar: ['grammar', 'nguphap', '文法', 'ぶんぽう'],
  vocabulary: ['vocabulary', 'vocab', 'tuvung', '語彙', 'ごい', '単語'],
  kanji: ['kanji', 'hantu', '漢字', 'かんじ'],
  reading: ['reading', 'dochieu', '読解', 'どっかい'],
  listening: ['listening', 'nghehieu', 'nghe', '聴解', 'ちょうかい'],
  other: ['other', 'khac', 'その他'],
};
const CATEGORY_BY_NAME = new Map<string, QuestionCategory>(
  QUESTION_CATEGORIES.flatMap((category) => CATEGORY_NAMES[category].map((name) => [plain(name), category] as const)),
);

/** The category a piece of text names, in English, Vietnamese or Japanese. */
export function readCategory(text: string): QuestionCategory | undefined {
  return CATEGORY_BY_NAME.get(plain(text));
}

export function readLevel(text: string): string | undefined {
  const level = text.trim().normalize('NFKC').toUpperCase();
  return (SUPPORTED_LEVELS as readonly string[]).includes(level) ? level : undefined;
}

export function readAnswerId(text: string): AnswerId | undefined {
  const id = text.trim().normalize('NFKC').toUpperCase();
  return (ANSWER_IDS as readonly string[]).includes(id) ? (id as AnswerId) : undefined;
}

function readDifficulty(text: string): number | undefined {
  if (text.trim() === '') return 1;
  const value = Number(text.trim());
  return Number.isInteger(value) && value >= 1 && value <= 5 ? value : undefined;
}

/** null: no limit of its own. undefined: not a usable number. */
function readTimeLimit(text: string): number | null | undefined {
  if (text.trim() === '') return null;
  const value = Number(text.trim().replace(',', '.'));
  return Number.isFinite(value) && value > 0 && value <= 3600 ? value : undefined;
}

export function readTags(text: string): string[] {
  return [...new Set(text.split(/[,;、]/).map((tag) => tag.trim()).filter(Boolean))];
}

const isBlank = (text: LocalizedText): boolean =>
  typeof text === 'string' ? text.trim() === '' : Object.values(text).every((value) => value.trim() === '');

/** Trims a text, drops empty languages, and turns "nothing" into undefined. */
function tidy(text: LocalizedText): LocalizedText | undefined {
  if (isBlank(text)) return undefined;
  if (typeof text === 'string') return text.trim();
  return Object.fromEntries(
    Object.entries(text)
      .map(([language, value]) => [language, value.trim()] as const)
      .filter(([, value]) => value !== ''),
  );
}

/**
 * Checks every draft. Nothing is corrected here: a record is either usable as
 * written, usable but waiting for an answer key, or invalid with the reasons listed.
 */
export function validateDrafts(drafts: readonly DraftQuestion[], context: ValidationContext): DraftCheck[] {
  const given = drafts.map((draft) => draft.id.trim());
  const counts = new Map<string, number>();
  for (const id of given) if (id !== '') counts.set(id, (counts.get(id) ?? 0) + 1);

  // Generated IDs never collide with one that was given, in this file or in another pack.
  const taken = new Set<string>([...counts.keys(), ...context.otherIds.keys()]);
  let next = 1;
  const generate = (): string => {
    for (;;) {
      const candidate = `${context.packId || 'pack'}-${String(next++).padStart(3, '0')}`;
      if (!taken.has(candidate)) {
        taken.add(candidate);
        return candidate;
      }
    }
  };

  return drafts.map((draft, index) => {
    const issues: DraftIssue[] = [];
    const givenId = given[index] ?? '';

    if (givenId !== '') {
      if (!ID_PATTERN.test(givenId)) issues.push({ field: 'id', code: 'idInvalid' });
      else if ((counts.get(givenId) ?? 0) > 1) issues.push({ field: 'id', code: 'idDuplicate' });
    }
    if (draft.level.trim() !== '' && !readLevel(draft.level)) issues.push({ field: 'level', code: 'levelUnsupported' });
    if (draft.category.trim() !== '' && !readCategory(draft.category)) {
      issues.push({ field: 'category', code: 'categoryUnsupported' });
    }
    if (draft.question.trim() === '') issues.push({ field: 'question', code: 'questionMissing' });

    const answers = draft.answers.map((answer) => answer.trim());
    answers.forEach((answer, position) => {
      const field = ANSWER_FIELDS[position];
      if (answer === '' && field) issues.push({ field, code: 'answerMissing' });
    });
    const filled = answers.filter((answer) => answer !== '');
    if (new Set(filled).size !== filled.length) issues.push({ field: 'answers', code: 'answersRepeated' });
    if (draft.extraAnswers.length > 0) issues.push({ field: 'answers', code: 'extraAnswers' });

    const hasKey = draft.correctAnswer.trim() !== '';
    if (hasKey && !readAnswerId(draft.correctAnswer)) issues.push({ field: 'correctAnswer', code: 'correctAnswerInvalid' });
    if (readDifficulty(draft.difficulty) === undefined) issues.push({ field: 'difficulty', code: 'difficultyInvalid' });
    if (readTimeLimit(draft.timeLimit) === undefined) issues.push({ field: 'timeLimit', code: 'timeLimitInvalid' });

    const id = givenId !== '' ? givenId : generate();
    const sharedWith = context.otherIds.get(id);
    const status = issues.length > 0 ? 'invalid' : hasKey ? 'ready' : 'needsReview';
    return { status, issues, id, ...(sharedWith === undefined ? {} : { sharedWith }) };
  });
}

export interface PackDetails {
  id: string;
  name: LocalizedText;
  /** Used for questions that name no level of their own. */
  level: string;
  /** Used for questions that name no category of their own. */
  defaultCategory: QuestionCategory;
  description?: LocalizedText;
  tags?: string[];
  /** Where the pack came from, e.g. the file name. */
  source: string;
  createdAt?: string;
}

export type PackDetailIssue = 'idInvalid' | 'idReserved' | 'nameMissing' | 'levelUnsupported';

/** A pack ID made from a file name, e.g. "Đề thi N5 (1).docx" → "de-thi-n5-1". Never one of `reservedIds`. */
export function suggestPackId(fileName: string, reservedIds: ReadonlySet<string>): string {
  const base =
    fileName
      .replace(/\.[^.]+$/, '')
      .normalize('NFKD')
      .replace(/\p{M}/gu, '')
      .replace(/đ/gi, 'd')
      .replace(/[^A-Za-z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .toLowerCase() || 'pack';
  let id = base;
  for (let suffix = 2; reservedIds.has(id); suffix += 1) id = `${base}-${suffix}`;
  return id;
}

/** `reservedIds`: packs shipped with the game, which an import may not replace. */
export function checkPackDetails(details: PackDetails, reservedIds: ReadonlySet<string>): PackDetailIssue[] {
  const issues: PackDetailIssue[] = [];
  if (!ID_PATTERN.test(details.id)) issues.push('idInvalid');
  else if (reservedIds.has(details.id)) issues.push('idReserved');
  if (isBlank(details.name)) issues.push('nameMissing');
  if (!readLevel(details.level)) issues.push('levelUnsupported');
  return issues;
}

/**
 * Builds the pack to save. Call only when no draft is invalid and the details
 * pass `checkPackDetails`; throws otherwise, so a broken pack can never be stored.
 */
export function buildPack(
  details: PackDetails,
  drafts: readonly DraftQuestion[],
  checks: readonly DraftCheck[],
  now: string,
): QuestionSet {
  const level = readLevel(details.level) ?? details.level;

  const questions = drafts.map((draft, index): Question => {
    const check = checks[index];
    if (!check || check.status === 'invalid') throw new Error(`Record ${index + 1} is not valid and cannot be saved.`);
    const correctAnswer = readAnswerId(draft.correctAnswer);
    const translation = tidy(draft.translation);
    const explanation = tidy(draft.explanation);
    const timeLimit = readTimeLimit(draft.timeLimit);

    return {
      id: check.id,
      level: readLevel(draft.level) ?? level,
      category: readCategory(draft.category) ?? details.defaultCategory,
      question: draft.question.trim(),
      furigana: draft.furigana.trim(),
      ...(translation === undefined ? {} : { translation }),
      answers: ANSWER_IDS.map((id, position) => ({ id, text: (draft.answers[position] ?? '').trim() })),
      ...(correctAnswer === undefined ? {} : { correctAnswer }),
      ...(explanation === undefined ? {} : { explanation }),
      difficulty: readDifficulty(draft.difficulty) ?? 1,
      ...(typeof timeLimit === 'number' ? { timeLimit } : {}),
      ...draft.carry,
      tags: readTags(draft.tags),
      status: correctAnswer === undefined ? 'needs_review' : 'ready',
      // Why the question is waiting is kept with it, as a code the interface can translate.
      reviewNotes: correctAnswer === undefined ? ['noAnswerKey', ...draft.notes.map((note) => note.code)] : [],
    };
  });

  const description = details.description === undefined ? undefined : tidy(details.description);
  return QuestionSetSchema.parse({
    schemaVersion: 1,
    id: details.id,
    name: tidy(details.name) ?? details.id,
    ...(description === undefined ? {} : { description }),
    level,
    tags: details.tags ?? [],
    source: details.source,
    createdAt: details.createdAt ?? now,
    updatedAt: now,
    questions,
  });
}

/** How many drafts are in each state. */
export function countChecks(checks: readonly DraftCheck[]): Record<DraftCheck['status'], number> {
  const counts = { ready: 0, needsReview: 0, invalid: 0 };
  for (const check of checks) counts[check.status] += 1;
  return counts;
}
