// Regenerates the downloadable templates in public/templates and the PDF
// fixtures in tests/fixtures/import. Run with: npm run make:samples
// The PDFs are printed by the Microsoft Edge that Playwright already uses.
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import { makeDocx } from '../tests/helpers/docx.ts';

const root = resolve(import.meta.dirname, '..');
const templates = resolve(root, 'public/templates');
const fixtures = resolve(root, 'tests/fixtures/import');
mkdirSync(templates, { recursive: true });
mkdirSync(fixtures, { recursive: true });

const COLUMNS = [
  'id', 'level', 'category', 'question', 'furigana', 'answerA', 'answerB', 'answerC', 'answerD', 'correctAnswer',
  'translation', 'translation_vi', 'translation_en', 'explanation', 'explanation_vi', 'explanation_en',
  'difficulty', 'timeLimit', 'tags',
];

/** Three example questions. The third has no answer on purpose: it is imported as "needs an answer". */
const examples = [
  {
    id: 'sample-001', level: 'N5', category: 'vocabulary',
    question: '「ねこ」の いみは どれですか。', furigana: '',
    answers: ['con chó', 'con mèo', 'con chim', 'con cá'], correctAnswer: 'B',
    translation: { vi: 'Nghĩa của "ねこ" là gì?', en: 'What does "ねこ" mean?' },
    explanation: { vi: 'ねこ (猫) là con mèo.', en: 'ねこ (猫) means cat.' },
    difficulty: 1, tags: ['animals'],
  },
  {
    id: 'sample-002', level: 'N5', category: 'grammar',
    question: 'わたしは まいにち がっこう（　）いきます。', furigana: '',
    answers: ['を', 'に', 'が', 'で'], correctAnswer: 'B',
    translation: { vi: 'Tôi đi đến trường mỗi ngày.', en: 'I go to school every day.' },
    explanation: { vi: 'Trợ từ に chỉ điểm đến của động từ いきます.', en: 'The particle に marks the destination of いきます.' },
    difficulty: 1, tags: ['particles'],
  },
  {
    id: 'sample-003', level: 'N5', category: 'kanji',
    question: '「水」の よみかたは どれですか。', furigana: '',
    answers: ['みず', 'ひ', 'き', 'つち'], correctAnswer: '',
    translation: { vi: 'Cách đọc của chữ 「水」 là gì?', en: 'How is 「水」 read?' },
    explanation: { vi: '', en: '' },
    difficulty: 1, tags: [],
  },
];

const rows = [
  COLUMNS,
  ...examples.map((q) => [
    q.id, q.level, q.category, q.question, q.furigana, ...q.answers, q.correctAnswer,
    '', q.translation.vi, q.translation.en, '', q.explanation.vi, q.explanation.en,
    String(q.difficulty), '', q.tags.join(', '),
  ]),
];

// CSV: UTF-8 with a byte-order mark, so Excel shows Japanese correctly.
writeFileSync(resolve(templates, 'question-pack-template.csv'), `\ufeff${Papa.unparse(rows, { newline: '\r\n' })}\r\n`, 'utf8');

// XLSX: every cell as text.
const sheet = XLSX.utils.aoa_to_sheet(rows.map((row) => row.map((cell) => ({ t: 's', v: cell }))));
sheet['!cols'] = COLUMNS.map((name) => ({ wch: /question|explanation|translation/.test(name) ? 40 : 14 }));
const workbook = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(workbook, sheet, 'Questions');
writeFileSync(resolve(templates, 'question-pack-template.xlsx'), XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' }));

// JSON: a complete pack in the documented format.
const strip = (text) => Object.fromEntries(Object.entries(text).filter(([, value]) => value !== ''));
const pack = {
  schemaVersion: 1,
  id: 'my_first_pack',
  name: { vi: 'Bộ câu hỏi mẫu', en: 'Example pack' },
  description: { vi: 'Ba câu hỏi mẫu để bạn sửa lại.', en: 'Three example questions for you to edit.' },
  level: 'N5',
  tags: ['example'],
  source: 'template',
  questions: examples.map((q) => ({
    id: q.id,
    level: q.level,
    category: q.category,
    question: q.question,
    furigana: q.furigana,
    translation: q.translation,
    answers: q.answers.map((text, index) => ({ id: 'ABCD'[index], text })),
    ...(q.correctAnswer ? { correctAnswer: q.correctAnswer } : {}),
    ...(Object.keys(strip(q.explanation)).length ? { explanation: strip(q.explanation) } : {}),
    difficulty: q.difficulty,
    tags: q.tags,
    status: q.correctAnswer ? 'ready' : 'needs_review',
    reviewNotes: q.correctAnswer ? [] : ['noAnswerKey'],
  })),
};
writeFileSync(resolve(templates, 'question-pack-example.json'), `${JSON.stringify(pack, null, 2)}\n`, 'utf8');

// Text, Word and PDF: the document layout the importer reads.
const documentLines = [
  'Bài kiểm tra mẫu N5',
  '',
  '1. 「ねこ」の いみは どれですか。',
  'A. con chó',
  'B. con mèo',
  'C. con chim',
  'D. con cá',
  'Đáp án: B',
  'Giải thích: ねこ (猫) là con mèo.',
  '',
  '2. わたしは まいにち がっこう（　）いきます。',
  'A. を　B. に　C. が　D. で',
  '',
  '3. 「水」の よみかたは どれですか。',
  'A. みず',
  'B. ひ',
  'C. き',
  'D. つち',
  '',
  'Đáp án',
  '2. B',
];
writeFileSync(resolve(templates, 'sample-questions.txt'), `${documentLines.join('\r\n')}\r\n`, 'utf8');
writeFileSync(resolve(templates, 'sample-questions.docx'), await makeDocx(documentLines.filter((line) => line !== '')));

const escapeHtml = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const browser = await chromium.launch({ channel: 'msedge' });
try {
  const page = await browser.newPage();
  const style = '<style>body{font-family:"Yu Gothic","Meiryo","Noto Sans JP",sans-serif;font-size:14pt;line-height:1.9;margin:0}p{margin:0}</style>';

  await page.setContent(`<!doctype html><html lang="ja"><meta charset="utf-8">${style}<body>${documentLines.map((line) => `<p>${escapeHtml(line) || '&nbsp;'}</p>`).join('')}</body></html>`);
  writeFileSync(resolve(templates, 'sample-questions.pdf'), await page.pdf({ format: 'A4', margin: { top: '20mm', bottom: '20mm', left: '20mm', right: '20mm' } }));

  // Two pages: questions on the first, the answer key on the second.
  const pageOne = ['1. 「いぬ」の いみは どれですか。', 'A. con chó', 'B. con mèo', 'C. con chim', 'D. con cá', '2. 「山」の よみかたは どれですか。', 'A. かわ　B. やま　C. うみ　D. そら'];
  const pageTwo = ['Đáp án', '1. A  2. B'];
  const paragraphs = (lines) => lines.map((line) => `<p>${escapeHtml(line)}</p>`).join('');
  await page.setContent(`<!doctype html><html lang="ja"><meta charset="utf-8">${style}<body>${paragraphs(pageOne)}<div style="break-before:page"></div>${paragraphs(pageTwo)}</body></html>`);
  writeFileSync(resolve(fixtures, 'two-pages.pdf'), await page.pdf({ format: 'A4', margin: { top: '20mm', bottom: '20mm', left: '20mm', right: '20mm' } }));

  // A "scanned" page: the text is drawn into a picture, so the PDF contains no text at all.
  await page.setContent('<!doctype html><html><body style="margin:0"><img id="scan" alt=""></body></html>');
  await page.evaluate(async () => {
    const canvas = document.createElement('canvas');
    canvas.width = 600;
    canvas.height = 300;
    const context = canvas.getContext('2d');
    context.fillStyle = '#fff';
    context.fillRect(0, 0, 600, 300);
    context.fillStyle = '#000';
    context.font = '24px sans-serif';
    context.fillText('1. ねこ の いみは どれですか。', 20, 60);
    context.fillText('A. dog  B. cat  C. bird  D. fish', 20, 110);
    const image = document.getElementById('scan');
    image.src = canvas.toDataURL('image/png');
    await image.decode();
  });
  writeFileSync(resolve(fixtures, 'scanned.pdf'), await page.pdf({ format: 'A4' }));
} finally {
  await browser.close();
}

console.log('Templates written to public/templates, PDF fixtures to tests/fixtures/import.');
