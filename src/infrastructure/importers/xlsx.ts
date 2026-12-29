import { ImportError, type ImportNotice } from '../../core/import/types';

/** The spreadsheet library is large, so it is loaded only when a spreadsheet is read or written. */
const loadXlsx = () => import('xlsx');

export interface SheetRows {
  rows: string[][];
  notices: ImportNotice[];
}

/** The first sheet that has content, as text cells exactly as the spreadsheet displays them. */
export async function readXlsx(bytes: Uint8Array): Promise<SheetRows> {
  const XLSX = await loadXlsx();
  let sheets: { name: string; rows: string[][] }[];
  try {
    const workbook = XLSX.read(bytes, { type: 'array', cellFormula: false, cellHTML: false });
    sheets = workbook.SheetNames.map((name) => {
      const sheet = workbook.Sheets[name];
      const rows = sheet ? XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, raw: false, defval: '', blankrows: true }) : [];
      return { name, rows: rows.map((row) => row.map((cell) => (cell === null || cell === undefined ? '' : String(cell)))) };
    });
  } catch (cause) {
    throw new ImportError('unreadable', { detail: cause instanceof Error ? cause.message : String(cause) });
  }

  const filled = sheets.filter((sheet) => sheet.rows.some((row) => row.some((cell) => cell.trim() !== '')));
  const [used, ...others] = filled;
  if (!used) throw new ImportError('noQuestions');

  const notices: ImportNotice[] = [];
  if (others.length > 0) {
    notices.push({ code: 'otherSheetsIgnored', values: { used: used.name, ignored: others.map((sheet) => sheet.name).join(', ') } });
  }
  return { rows: used.rows, notices };
}

/** Rows as an .xlsx file. Every cell is written as text, never as a formula. */
export async function toXlsx(rows: readonly (readonly string[])[], sheetName: string): Promise<Uint8Array> {
  const XLSX = await loadXlsx();
  const sheet = XLSX.utils.aoa_to_sheet(rows.map((row) => row.map((cell) => ({ t: 's' as const, v: cell }))));
  sheet['!cols'] = (rows[0] ?? []).map((header) => ({ wch: /question|explanation|translation/.test(header) ? 40 : 14 }));
  const workbook = XLSX.utils.book_new();
  // Sheet names may not contain \ / ? * [ ] : and are limited to 31 characters.
  XLSX.utils.book_append_sheet(workbook, sheet, sheetName.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31) || 'Questions');
  return new Uint8Array(XLSX.write(workbook, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer);
}
