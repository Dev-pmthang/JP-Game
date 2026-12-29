import { ImportError, MAX_IMPORT_BYTES, type ImportFormat } from './types';

const startsWith = (bytes: Uint8Array, signature: readonly number[]): boolean =>
  signature.every((byte, index) => bytes[index] === byte);

const ZIP = [0x50, 0x4b, 0x03, 0x04];
const PDF = [0x25, 0x50, 0x44, 0x46]; // %PDF
const OLE = [0xd0, 0xcf, 0x11, 0xe0]; // legacy Word and Excel

const BY_EXTENSION: Record<string, ImportFormat> = {
  json: 'json',
  csv: 'csv',
  xlsx: 'xlsx',
  docx: 'docx',
  pdf: 'pdf',
  txt: 'txt',
};

/**
 * Decides how to read a file from its name and first bytes. Throws an
 * ImportError that says why when the file cannot be imported.
 */
export function detectFormat(fileName: string, bytes: Uint8Array): ImportFormat {
  const extension = /\.([A-Za-z0-9]+)$/.exec(fileName)?.[1]?.toLowerCase() ?? '';

  if (bytes.length === 0) throw new ImportError('emptyFile');
  if (bytes.length > MAX_IMPORT_BYTES) throw new ImportError('tooLarge', { megabytes: MAX_IMPORT_BYTES / 1024 / 1024 });

  if (extension === 'doc' || (extension === '' && startsWith(bytes, OLE))) throw new ImportError('legacyDoc');
  if (extension === 'xls') throw new ImportError('legacyXls');

  const format = BY_EXTENSION[extension];
  if (!format) throw new ImportError('unknownFormat', { extension: extension || '?' });

  // A renamed file would otherwise fail later with an error nobody can act on.
  const zip = startsWith(bytes, ZIP);
  const pdf = startsWith(bytes, PDF);
  if (startsWith(bytes, OLE)) throw new ImportError(format === 'xlsx' ? 'legacyXls' : 'legacyDoc');
  if ((format === 'xlsx' || format === 'docx') && !zip) throw new ImportError('mismatchedFormat', { extension });
  if (format === 'pdf' && !pdf) throw new ImportError('mismatchedFormat', { extension });
  if ((format === 'json' || format === 'csv' || format === 'txt') && (zip || pdf)) {
    throw new ImportError('mismatchedFormat', { extension });
  }
  return format;
}
