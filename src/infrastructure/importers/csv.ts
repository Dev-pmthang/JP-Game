import Papa from 'papaparse';
import { ImportError } from '../../core/import/types';

// A spreadsheet program runs a cell that starts with one of these as a formula.
const FORMULA_START = /^[=+\-@\t\r]/;

/** The records of a CSV file as text cells. Throws if the file is not well-formed CSV. */
export function parseCsv(text: string): string[][] {
  const result = Papa.parse<string[]>(text, { skipEmptyLines: false });
  // "Undetectable delimiter" only means the file has a single column.
  const problem = result.errors.find((error) => error.type !== 'Delimiter');
  if (problem) {
    const row = typeof problem.row === 'number' ? problem.row + 1 : '?';
    throw new ImportError('unreadable', { detail: `CSV, row ${row}: ${problem.message}` });
  }
  return result.data.map((row) =>
    row.map((cell) => {
      const value = String(cell);
      // Undo the guard `toCsv` adds, so an exported file comes back unchanged.
      return value.startsWith("'") && FORMULA_START.test(value.slice(1)) ? value.slice(1) : value;
    }),
  );
}

/**
 * Rows as a CSV file: UTF-8 with a byte-order mark so that Excel shows Japanese
 * correctly, and with formula-like cells defused by a leading apostrophe.
 */
export function toCsv(rows: readonly (readonly string[])[]): string {
  const guarded = rows.map((row) => row.map((cell) => (FORMULA_START.test(cell) ? `'${cell}` : cell)));
  return `\ufeff${Papa.unparse(guarded, { newline: '\r\n' })}\r\n`;
}
