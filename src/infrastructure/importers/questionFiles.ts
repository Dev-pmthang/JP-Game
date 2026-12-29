import type { ExportedFile, ExportFormat, PickedFile, QuestionFiles } from '../../application/ports/QuestionFiles';
import { detectFormat } from '../../core/import/format';
import { draftsFromJson, packToJson } from '../../core/import/jsonPack';
import { draftsFromTable, packToTable } from '../../core/import/table';
import { parseQuestionText } from '../../core/import/textGrammar';
import { ImportError, MAX_IMPORT_QUESTIONS, type ImportNotice, type ParsedImport } from '../../core/import/types';
import type { QuestionSet } from '../../core/schemas/question';
import { decodeText } from './decodeText';
import { readDocx } from './docx';
import { readPdf, type PdfSetup } from './pdf';
import { readXlsx, toXlsx } from './xlsx';

const encodingNotice = (encoding: string): ImportNotice[] =>
  encoding === 'UTF-8' ? [] : [{ code: 'encoding', values: { name: encoding } }];

async function parse(file: PickedFile, loadPdf: () => Promise<PdfSetup>): Promise<ParsedImport> {
  const format = detectFormat(file.name, file.bytes);

  switch (format) {
    case 'json': {
      const { text, encoding } = decodeText(file.bytes);
      let value: unknown;
      try {
        value = JSON.parse(text);
      } catch (cause) {
        throw new ImportError('unreadable', { detail: cause instanceof Error ? cause.message : 'JSON' });
      }
      const parsed = draftsFromJson(value);
      return { format, ...parsed, notices: [...encodingNotice(encoding), ...parsed.notices] };
    }
    case 'csv': {
      const { text, encoding } = decodeText(file.bytes);
      const { parseCsv } = await import('./csv');
      const { drafts, notices } = draftsFromTable(parseCsv(text));
      return { format, drafts, notices: [...encodingNotice(encoding), ...notices], meta: {} };
    }
    case 'xlsx': {
      const sheet = await readXlsx(file.bytes);
      const { drafts, notices } = draftsFromTable(sheet.rows);
      return { format, drafts, notices: [...sheet.notices, ...notices], meta: {} };
    }
    case 'txt': {
      const { text, encoding } = decodeText(file.bytes);
      const { drafts, notices } = parseQuestionText(text.split(/\r\n|\r|\n/));
      return { format, drafts, notices: [...encodingNotice(encoding), ...notices], meta: {} };
    }
    case 'docx': {
      const document = await readDocx(file.bytes);
      const { drafts, notices } = parseQuestionText(document.lines);
      return { format, drafts, notices: [...notices, ...(document.numberingRebuilt ? [{ code: 'listNumberingRebuilt' as const }] : [])], meta: {} };
    }
    case 'pdf': {
      const document = await readPdf(file.bytes, loadPdf);
      const { drafts, notices } = parseQuestionText(document.lines);
      const missing: ImportNotice[] =
        document.pagesWithoutText.length > 0 ? [{ code: 'pagesWithoutText', values: { pages: document.pagesWithoutText.join(', ') } }] : [];
      return { format, drafts, notices: [...notices, ...missing], meta: {} };
    }
  }
}

const safeName = (pack: QuestionSet): string => pack.id.replace(/[^A-Za-z0-9_-]/g, '_') || 'question-pack';

/** `loadPdf` supplies PDF.js: the browser build in the app, the Node build in tests. */
export function createQuestionFiles(loadPdf: () => Promise<PdfSetup>): QuestionFiles {
  return {
    async read(file) {
      const parsed = await parse(file, loadPdf);
      if (parsed.drafts.length > MAX_IMPORT_QUESTIONS) {
        throw new ImportError('tooManyQuestions', { count: parsed.drafts.length, max: MAX_IMPORT_QUESTIONS });
      }
      return parsed;
    },

    async export(pack: QuestionSet, format: ExportFormat): Promise<ExportedFile> {
      const name = `${safeName(pack)}.${format}`;
      if (format === 'json') return { name, type: 'application/json', data: packToJson(pack) };
      if (format === 'csv') {
        const { toCsv } = await import('./csv');
        return { name, type: 'text/csv;charset=utf-8', data: toCsv(packToTable(pack)) };
      }
      return {
        name,
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        data: await toXlsx(packToTable(pack), pack.id),
      };
    },
  };
}
