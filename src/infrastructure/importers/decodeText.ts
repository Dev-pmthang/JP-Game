import { ImportError } from '../../core/import/types';

export interface DecodedText {
  text: string;
  /** 'UTF-8', 'UTF-16' or 'Shift_JIS'. */
  encoding: string;
}

const decode = (bytes: Uint8Array, label: string): string | null => {
  try {
    return new TextDecoder(label, { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
};

/**
 * Reads a text file as UTF-8 (with or without a byte-order mark), UTF-16 with
 * a mark, or Shift_JIS, which older Japanese tools still write. A file that is
 * none of these is refused instead of being shown as garbled text.
 */
export function decodeText(bytes: Uint8Array): DecodedText {
  const [a, b, c] = bytes;
  const attempt = (): [string | null, string] => {
    if (a === 0xef && b === 0xbb && c === 0xbf) return [decode(bytes.subarray(3), 'utf-8'), 'UTF-8'];
    if (a === 0xff && b === 0xfe) return [decode(bytes.subarray(2), 'utf-16le'), 'UTF-16'];
    if (a === 0xfe && b === 0xff) return [decode(bytes.subarray(2), 'utf-16be'), 'UTF-16'];
    const utf8 = decode(bytes, 'utf-8');
    return utf8 !== null ? [utf8, 'UTF-8'] : [decode(bytes, 'shift_jis'), 'Shift_JIS'];
  };
  const [text, encoding] = attempt();

  // A NUL character means binary data, or UTF-16 without a mark.
  if (text === null || text.includes('\u0000')) throw new ImportError('encoding');
  return { text, encoding };
}
