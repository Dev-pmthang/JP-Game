import { ANSWER_IDS, type QuestionSet } from '../schemas/question';
import type { LocalizedText } from '../schemas/localized';
import { emptyDraft, ImportError, splitAnswers, type DraftQuestion, type ImportNotice, type ParsedImport } from './types';

type Json = Record<string, unknown>;
const isObject = (value: unknown): value is Json => typeof value === 'object' && value !== null && !Array.isArray(value);

/** Text as written. A number is shown as typed; anything else is not text. */
const text = (value: unknown): string =>
  typeof value === 'string' ? value : typeof value === 'number' && Number.isFinite(value) ? String(value) : '';

function localized(value: unknown): LocalizedText {
  if (!isObject(value)) return text(value);
  return Object.fromEntries(Object.entries(value).filter((entry): entry is [string, string] => typeof entry[1] === 'string'));
}

const first = (record: Json, ...names: string[]): unknown => names.map((name) => record[name]).find((value) => value !== undefined);

function draftFromRecord(record: unknown, key: number): DraftQuestion {
  const draft = emptyDraft(key, { kind: 'record', index: key });
  if (!isObject(record)) {
    draft.notes.push({ code: 'notARecord' });
    return draft;
  }

  draft.id = text(record.id);
  draft.level = text(record.level);
  draft.category = text(record.category);
  draft.question = text(first(record, 'question', 'prompt'));
  draft.furigana = text(record.furigana);
  draft.translation = localized(first(record, 'translation', 'meaning'));
  draft.explanation = localized(record.explanation);
  draft.difficulty = text(record.difficulty);
  draft.timeLimit = text(record.timeLimit);
  draft.tags = Array.isArray(record.tags) ? record.tags.map(text).filter(Boolean).join(', ') : text(record.tags);
  if (typeof record.audio === 'string') draft.carry.audio = record.audio;
  if (typeof record.image === 'string') draft.carry.image = record.image;

  // The game's format: answers [{ id: "A", text }]. The specification's: options [text × 4].
  const choices = first(record, 'answers', 'options');
  let labelsUsable = true;
  if (Array.isArray(choices)) {
    const labelled = choices.every((choice) => isObject(choice));
    if (labelled) {
      const labels = choices.map((choice) => text((choice as Json).id).toUpperCase());
      // Labels other than A, B, C, D in order cannot be matched to an answer key with certainty.
      labelsUsable = labels.slice(0, 4).every((label, index) => label === ANSWER_IDS[index]);
      Object.assign(draft, splitAnswers(choices.map((choice) => text((choice as Json).text))));
    } else {
      Object.assign(draft, splitAnswers(choices.map(text)));
    }
  }

  const letter = text(record.correctAnswer);
  const index = record.correctOptionIndex;
  const fromIndex = index === undefined ? '' : typeof index === 'number' && Number.isInteger(index) && index >= 0 && index <= 3 ? (ANSWER_IDS[index] ?? '') : text(index) || '?';

  if (!labelsUsable) {
    if (letter !== '' || fromIndex !== '') draft.notes.push({ code: 'irregularOptionLabels' });
  } else if (letter !== '' && fromIndex !== '' && letter.toUpperCase() !== fromIndex) {
    draft.notes.push({ code: 'conflictingAnswerKey' });
  } else {
    draft.correctAnswer = letter !== '' ? letter : fromIndex;
  }
  return draft;
}

/**
 * Reads a parsed JSON value: a whole question pack, or a bare list of
 * questions, in the game's format or in the specification's
 * (`prompt`, `options`, `correctOptionIndex`).
 */
export function draftsFromJson(value: unknown): Omit<ParsedImport, 'format'> {
  const records = Array.isArray(value) ? value : isObject(value) && Array.isArray(value.questions) ? value.questions : null;
  if (records === null) throw new ImportError('unreadable', { detail: 'questions' });
  if (records.length === 0) throw new ImportError('noQuestions');

  const meta: ParsedImport['meta'] = {};
  if (isObject(value)) {
    if (typeof value.id === 'string') meta.id = value.id;
    if (typeof value.name === 'string' || isObject(value.name)) meta.name = localized(value.name);
    if (typeof value.level === 'string') meta.level = value.level;
    if (typeof value.description === 'string' || isObject(value.description)) meta.description = localized(value.description);
    if (Array.isArray(value.tags)) meta.tags = value.tags.map(text).filter(Boolean);
  }

  const notices: ImportNotice[] = [];
  // A question marked for review but carrying an answer would come back as playable; say so.
  if (records.some((record) => isObject(record) && record.status === 'needs_review' && text(record.correctAnswer) !== '')) {
    notices.push({ code: 'statusRecomputed' });
  }
  return { drafts: records.map((record, index) => draftFromRecord(record, index + 1)), notices, meta };
}

/** A stored pack as drafts, for editing it in the import preview. */
export function draftsFromPack(pack: QuestionSet): DraftQuestion[] {
  return pack.questions.map((question, index) => {
    const draft = draftFromRecord(question, index + 1);
    draft.origin = { kind: 'stored', index: index + 1 };
    return draft;
  });
}

/** The pack as a JSON file in the documented format (docs/QUESTION_PACK_FORMAT.md). */
export function packToJson(pack: QuestionSet): string {
  return `${JSON.stringify(pack, null, 2)}\n`;
}
