import type { LocalizedText } from '../schemas/localized';

export const IMPORT_FORMATS = ['json', 'csv', 'xlsx', 'docx', 'pdf', 'txt'] as const;
export type ImportFormat = (typeof IMPORT_FORMATS)[number];

export const SUPPORTED_LEVELS = ['N5', 'N4', 'N3', 'N2', 'N1'] as const;

/** Largest file the importer reads. */
export const MAX_IMPORT_BYTES = 10 * 1024 * 1024;
/** Most questions one pack may hold. */
export const MAX_IMPORT_QUESTIONS = 2000;

export type Values = Record<string, string | number>;

/** Why a file could not be turned into a preview at all. */
export type ImportErrorCode =
  | 'legacyDoc' // .doc
  | 'legacyXls' // .xls
  | 'unknownFormat'
  | 'mismatchedFormat' // the content is not what the file name says
  | 'tooLarge'
  | 'emptyFile'
  | 'encoding'
  | 'unreadable' // values.detail
  | 'missingColumns' // values.columns
  | 'noQuestions'
  | 'tooManyQuestions' // values.count, values.max
  | 'scannedPdf'
  | 'protectedPdf';

export class ImportError extends Error {
  constructor(
    readonly code: ImportErrorCode,
    readonly values: Values = {},
  ) {
    super(`Import failed: ${code}`);
    this.name = 'ImportError';
  }
}

/** Something the player should know about how the file was read. Never blocks the import. */
export type ImportNoticeCode =
  | 'encoding' // values.name
  | 'ignoredColumns' // values.columns
  | 'otherSheetsIgnored' // values.used, values.ignored
  | 'linesIgnored' // values.count, values.sample
  | 'unmatchedKeys' // values.numbers
  | 'pagesWithoutText' // values.pages
  | 'listNumberingRebuilt'
  | 'extractedText'
  | 'statusRecomputed';

export interface ImportNotice {
  code: ImportNoticeCode;
  values?: Values;
}

/** A remark attached to one record by the parser. It is kept with a question saved for review. */
export type DraftNoteCode =
  | 'conflictingAnswerKey'
  | 'answerKeyUnreadable' // values.text
  | 'irregularOptionLabels'
  | 'ambiguousNumber' // two questions share a number, so the answer-key section cannot be applied
  | 'notARecord';

export interface DraftNote {
  code: DraftNoteCode;
  values?: Values;
}

export type DraftOrigin = { kind: 'row' | 'record' | 'question' | 'stored' | 'added'; index: number };

/**
 * One question as read from a file, before validation. Every editable field
 * is text, exactly as the player sees and corrects it.
 */
export interface DraftQuestion {
  /** Stable within one import session. */
  key: number;
  origin: DraftOrigin;
  /** Empty: an ID is generated when the pack is built. */
  id: string;
  /** Empty: the pack's level is used. */
  level: string;
  /** Empty: the import's default category is used. */
  category: string;
  question: string;
  furigana: string;
  answers: [string, string, string, string];
  /** Choices found beyond the fourth. The record is invalid until they are dealt with. */
  extraAnswers: string[];
  /** 'A'–'D', empty when the source gave no answer, or the unusable text that was found. */
  correctAnswer: string;
  translation: LocalizedText;
  explanation: LocalizedText;
  /** Empty: 1. */
  difficulty: string;
  /** Seconds. Empty: the battle's own limit. */
  timeLimit: string;
  /** Separated by commas or semicolons. */
  tags: string;
  notes: DraftNote[];
  /** Fields the editor does not show, carried through unchanged. */
  carry: { audio?: string; image?: string };
}

export function emptyDraft(key: number, origin: DraftOrigin): DraftQuestion {
  return {
    key,
    origin,
    id: '',
    level: '',
    category: '',
    question: '',
    furigana: '',
    answers: ['', '', '', ''],
    extraAnswers: [],
    correctAnswer: '',
    translation: '',
    explanation: '',
    difficulty: '',
    timeLimit: '',
    tags: '',
    notes: [],
    carry: {},
  };
}

/** What a reader hands to the preview. */
export interface ParsedImport {
  format: ImportFormat;
  drafts: DraftQuestion[];
  notices: ImportNotice[];
  /** Pack details found in the file, if any. */
  meta: { id?: string; name?: LocalizedText; level?: string; description?: LocalizedText; tags?: string[] };
}

/** Puts the first four choices in the answer slots and the rest aside. */
export function splitAnswers(choices: readonly string[]): Pick<DraftQuestion, 'answers' | 'extraAnswers'> {
  const at = (index: number): string => choices[index] ?? '';
  return { answers: [at(0), at(1), at(2), at(3)], extraAnswers: choices.slice(4) };
}
