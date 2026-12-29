import { ANSWER_IDS } from '../schemas/question';
import { emptyDraft, ImportError, splitAnswers, type DraftNote, type DraftQuestion, type ImportNotice } from './types';

/*
 * The layout this reader understands (docs/QUESTION_PACK_FORMAT.md):
 *
 *   1. Question text            a number, or 問1 / Câu 1 / Q1 / Question 1
 *   A. first choice             A–D with . ) : or 、, or ①–④; several may share a line
 *   B. second choice
 *   C. third choice
 *   D. fourth choice
 *   Đáp án: B                   optional (Answer / 正解 / 答え)
 *   Giải thích: …               optional (Explanation / 解説)
 *   Nghĩa: …                    optional (Meaning / 意味)
 *
 * or an answer-key section after the questions: a line "Đáp án" / "Answer key"
 * / "解答" followed by entries such as "1. B  2. A" or "1-B".
 *
 * Bold, colour, underline or an asterisk are never read as "this is the answer".
 */

const DIGIT = '0-9０-９';
const LETTER = 'A-Ha-hＡ-Ｈａ-ｈ';
const CIRCLED = '①②③④⑤⑥⑦⑧';
const MARK = '.．)）:：、';

const QUESTION_WORD = new RegExp(
  `^(?:Q|Câu(?:\\s+hỏi)?|Cau(?:\\s+hoi)?|Question|問題|問|第)\\s*([${DIGIT}]{1,4})\\s*問?\\s*[${MARK}]?\\s*(.*)$`,
  'iu',
);
const QUESTION_NUMBER = new RegExp(`^[(（]?([${DIGIT}]{1,4})[${MARK}](?![${DIGIT}])\\s*(.*)$`, 'u');
const OPTION_LETTER = new RegExp(`^[(（]?([${LETTER}])[${MARK}]\\s*(.*)$`, 'u');
const OPTION_CIRCLED = new RegExp(`^([${CIRCLED}])\\s*(.*)$`, 'u');
const INLINE_OPTION = new RegExp(`[\\s\\u3000]+[(（]?([${LETTER}])[${MARK}]\\s*|[\\s\\u3000]*([${CIRCLED}])\\s*`, 'gu');

const ANSWER_WORDS = '(?:bảng\\s+)?(?:Đáp\\s*án(?:\\s+đúng)?|Dap\\s*an(?:\\s+dung)?|Answer\\s*key|Answers?|Correct\\s+answer|正解|解答|答え|こたえ)';
const KEY_HEADING = new RegExp(`^${ANSWER_WORDS}\\s*[:：]?$`, 'iu');
const ANSWER_LINE = new RegExp(`^${ANSWER_WORDS}(?:\\s*[:：]\\s*|\\s+)(.+)$`, 'iu');
const ANSWER_VALUE = new RegExp(`^[(（]?([${LETTER}${CIRCLED}]|[${DIGIT}]{1,2})[)）]?[.．。]?$`, 'u');
const EXPLANATION_LINE = /^(?:Giải\s*thích|Giai\s*thich|Explanation|解説|説明)\s*[:：]\s*(.*)$/iu;
const MEANING_LINE = /^(?:Nghĩa|Nghia|Dịch|Meaning|Translation|意味|訳)\s*[:：]\s*(.*)$/iu;
const KEY_ENTRY = new RegExp(
  `[(（]?([${DIGIT}]{1,4})[)）]?\\s*[.．:：、\\-–—]?\\s*([A-Da-dＡ-Ｄａ-ｄ①②③④])(?![A-Za-z${DIGIT}])`,
  'gu',
);

const ascii = (text: string): string => text.normalize('NFKC');

/** 0 for A or ①, 1 for B or ②, and so on. */
function labelIndex(label: string): number {
  const circled = CIRCLED.indexOf(label);
  return circled >= 0 ? circled : ascii(label).toUpperCase().charCodeAt(0) - 65;
}
const isCircled = (label: string): boolean => CIRCLED.includes(label);

const CJK = /[\u3000-\u30ff\u3400-\u9fff\uff00-\uffef]/u;
/** Joins a wrapped line to what came before: no space inside Japanese text, one space otherwise. */
function join(before: string, line: string): string {
  if (before === '') return line;
  const needsSpace = !(CJK.test(before.slice(-1)) && CJK.test(line.slice(0, 1)));
  return `${before}${needsSpace ? ' ' : ''}${line}`;
}

interface Choice {
  index: number;
  circled: boolean;
  text: string;
}

interface Block {
  number: number;
  question: string;
  choices: Choice[];
  /** Answer tokens given inside the question, as written. */
  keys: string[];
  explanation: string;
  meaning: string;
  target: 'question' | 'choice' | 'explanation' | 'meaning';
  notes: DraftNote[];
}

/** The choice an answer token points at, or null when it cannot be matched to the labels used. */
function resolveKey(token: string, circledChoices: boolean): number | null {
  const tidy = ascii(token);
  const numeric = /^[0-9]+$/.test(tidy);
  // ②, or a plain 2, can only mean "the second choice" when the choices are numbered.
  if (isCircled(token) || numeric) {
    const index = isCircled(token) ? labelIndex(token) : Number(tidy) - 1;
    return circledChoices && index >= 0 ? index : null;
  }
  return circledChoices ? null : labelIndex(token);
}

/**
 * Reads questions from the lines of a document. Nothing is inferred: a
 * question with no stated answer comes out without one.
 */
export function parseQuestionText(lines: readonly string[]): { drafts: DraftQuestion[]; notices: ImportNotice[] } {
  const blocks: Block[] = [];
  const sectionKeys = new Map<number, Set<string>>();
  const ignored: string[] = [];
  let current: Block | null = null;
  let inKeySection = false;

  const startQuestion = (number: string, rest: string): void => {
    current = {
      number: Number(ascii(number)),
      question: rest.trim(),
      choices: [],
      keys: [],
      explanation: '',
      meaning: '',
      target: 'question',
      notes: [],
    };
    blocks.push(current);
    inKeySection = false;
  };

  const addChoices = (block: Block, label: string, rest: string): void => {
    // "A. x  B. y  C. z" on one line: split only where the labels continue in order.
    const pieces: { label: string; start: number; end: number }[] = [];
    let expected = labelIndex(label) + 1;
    for (const match of rest.matchAll(INLINE_OPTION)) {
      const found = match[1] ?? match[2] ?? '';
      if (labelIndex(found) !== expected || isCircled(found) !== isCircled(label)) continue;
      pieces.push({ label: found, start: match.index, end: match.index + match[0].length });
      expected += 1;
    }
    let from = 0;
    let currentLabel = label;
    for (const piece of pieces) {
      block.choices.push({ index: labelIndex(currentLabel), circled: isCircled(currentLabel), text: rest.slice(from, piece.start).trim() });
      currentLabel = piece.label;
      from = piece.end;
    }
    block.choices.push({ index: labelIndex(currentLabel), circled: isCircled(currentLabel), text: rest.slice(from).trim() });
    block.target = 'choice';
  };

  /** Records "1. B  2. A" style entries. False, and nothing recorded, unless the whole text is entries. */
  const readKeyEntries = (text: string): boolean => {
    const entries = [...text.matchAll(KEY_ENTRY)];
    const leftover = text.replace(KEY_ENTRY, '').replace(/[\s\u3000,;|、]/g, '');
    if (entries.length === 0 || leftover !== '') return false;
    for (const entry of entries) {
      const number = Number(ascii(entry[1] ?? ''));
      const keys = sectionKeys.get(number) ?? new Set<string>();
      keys.add(entry[2] ?? '');
      sectionKeys.set(number, keys);
    }
    return true;
  };

  for (const raw of lines) {
    const line = raw.replace(/\u00a0/g, ' ').trim();
    if (line === '') continue;

    if (KEY_HEADING.test(line)) {
      inKeySection = true;
      current = null;
      continue;
    }
    // "Đáp án: 1. B  2. A": a heading and its entries on one line.
    const headed = ANSWER_LINE.exec(line);
    if (headed && readKeyEntries(headed[1] ?? '')) {
      inKeySection = true;
      current = null;
      continue;
    }
    if (inKeySection && readKeyEntries(line)) continue;

    const question = QUESTION_WORD.exec(line) ?? QUESTION_NUMBER.exec(line);
    // Inside the answer-key section a numbered line is only a question if it could not be read as answers.
    if (question) {
      startQuestion(question[1] ?? '', question[2] ?? '');
      continue;
    }

    const block = current as Block | null;
    if (!block || inKeySection) {
      ignored.push(line);
      continue;
    }

    const answer = ANSWER_LINE.exec(line);
    if (answer) {
      const value = ANSWER_VALUE.exec((answer[1] ?? '').trim());
      if (value) block.keys.push(value[1] ?? '');
      else block.notes.push({ code: 'answerKeyUnreadable', values: { text: (answer[1] ?? '').trim().slice(0, 80) } });
      block.target = 'question';
      continue;
    }
    const explanation = EXPLANATION_LINE.exec(line);
    if (explanation) {
      block.explanation = join(block.explanation, (explanation[1] ?? '').trim());
      block.target = 'explanation';
      continue;
    }
    const meaning = MEANING_LINE.exec(line);
    if (meaning) {
      block.meaning = join(block.meaning, (meaning[1] ?? '').trim());
      block.target = 'meaning';
      continue;
    }

    const option = OPTION_LETTER.exec(line) ?? OPTION_CIRCLED.exec(line);
    if (option && block.target !== 'explanation' && block.target !== 'meaning') {
      const label = option[1] ?? '';
      // A–D (①–④) always start a choice. E–H only when they continue the sequence, so that
      // ordinary text such as "e.g." is not taken for one.
      if (labelIndex(label) < 4 || labelIndex(label) === block.choices.length) {
        addChoices(block, label, option[2] ?? '');
        continue;
      }
    }

    // A wrapped line belongs to whatever was being read.
    const last = block.choices.at(-1);
    if (block.target === 'choice' && last) last.text = join(last.text, line);
    else if (block.target === 'explanation') block.explanation = join(block.explanation, line);
    else if (block.target === 'meaning') block.meaning = join(block.meaning, line);
    else block.question = join(block.question, line);
  }

  if (blocks.length === 0) throw new ImportError('noQuestions');

  const timesUsed = new Map<number, number>();
  for (const block of blocks) timesUsed.set(block.number, (timesUsed.get(block.number) ?? 0) + 1);

  const drafts = blocks.map((block, position): DraftQuestion => {
    const draft = emptyDraft(position + 1, { kind: 'question', index: block.number });
    draft.question = block.question;
    draft.explanation = block.explanation;
    draft.translation = block.meaning;
    draft.notes = [...block.notes];
    Object.assign(draft, splitAnswers(block.choices.map((choice) => choice.text)));

    const circled = block.choices.some((choice) => choice.circled);
    const regular = block.choices.every((choice, index) => choice.index === index && choice.circled === circled);

    // Every answer stated for this question, from inside it and from the answer-key section.
    const stated: (number | string)[] = block.keys.map((token) => resolveKey(token, circled) ?? token);
    const fromSection = sectionKeys.get(block.number);
    if (fromSection) {
      if ((timesUsed.get(block.number) ?? 0) > 1) draft.notes.push({ code: 'ambiguousNumber', values: { number: block.number } });
      else for (const token of fromSection) stated.push(resolveKey(token, circled) ?? token);
    }

    const distinct = [...new Set(stated)];
    if (distinct.length > 1) {
      draft.notes.push({ code: 'conflictingAnswerKey' });
    } else if (distinct.length === 1) {
      const only = distinct[0];
      if (!regular) draft.notes.push({ code: 'irregularOptionLabels' });
      // An answer that does not match the labels is kept as written; validation reports it.
      else draft.correctAnswer = typeof only === 'number' ? (ANSWER_IDS[only] ?? String.fromCharCode(65 + only)) : String(only);
    }
    return draft;
  });

  const notices: ImportNotice[] = [{ code: 'extractedText' }];
  if (ignored.length > 0) {
    notices.push({ code: 'linesIgnored', values: { count: ignored.length, sample: ignored.slice(0, 3).map((line) => line.slice(0, 60)).join(' | ') } });
  }
  const numbers = new Set(blocks.map((block) => block.number));
  const unmatched = [...sectionKeys.keys()].filter((number) => !numbers.has(number));
  if (unmatched.length > 0) notices.push({ code: 'unmatchedKeys', values: { numbers: unmatched.join(', ') } });

  return { drafts, notices };
}

/** Whether a line begins a question ("1.", "問1", "Câu 1", "Q1" …). */
export function isQuestionStart(line: string): boolean {
  const text = line.trim();
  return QUESTION_WORD.test(text) || QUESTION_NUMBER.test(text);
}

/** Whether a line begins with a choice label ("A.", "b)", "①" …). */
export function startsWithLabel(line: string): boolean {
  const text = line.trim();
  return OPTION_LETTER.test(text) || OPTION_CIRCLED.test(text);
}