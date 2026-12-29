import { ImportError } from '../../core/import/types';

/** The parts of PDF.js this reader uses, so that the browser and the test build can both be passed in. */
export interface PdfEngine {
  getDocument(source: Record<string, unknown>): {
    promise: Promise<PdfDocument>;
    destroy(): Promise<void>;
  };
}
interface PdfDocument {
  numPages: number;
  getPage(number: number): Promise<{ getTextContent(): Promise<{ items: unknown[] }> }>;
}
export interface PdfSetup {
  engine: PdfEngine;
  /** Where the character maps for Japanese fonts are, ending in a slash. */
  cMapUrl: string;
}

export interface PdfLines {
  lines: string[];
  /** Pages on which no text was found, e.g. scanned pages. */
  pagesWithoutText: number[];
}

/** Longest document that is read. */
export const MAX_PDF_PAGES = 300;

interface Piece {
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

function toPiece(item: unknown): Piece | null {
  if (typeof item !== 'object' || item === null) return null;
  const { str, transform, width, height } = item as { str?: unknown; transform?: unknown; width?: unknown; height?: unknown };
  if (typeof str !== 'string' || str === '' || !Array.isArray(transform)) return null;
  const [, , , scaleY, x, y] = transform as number[];
  const size = typeof height === 'number' && height > 0 ? height : Math.abs(scaleY ?? 0);
  return { text: str, x: x ?? 0, y: y ?? 0, width: typeof width === 'number' ? width : 0, height: size || 10 };
}

/**
 * Many PDF fonts label common kanji with the code of the look-alike radical
 * (⽔ U+2F54 instead of 水 U+6C34). The two are drawn identically, so the
 * ordinary character is restored. Nothing else is changed: full-width
 * punctuation, circled numbers and kana stay exactly as they are.
 */
export function restoreKanji(text: string): string {
  return text.replace(/[\u2e80-\u2eff\u2f00-\u2fdf]/g, (radical) => radical.normalize('NFKC'));
}

/** Groups the pieces of text on a page into lines, top to bottom and left to right. */
export function piecesToLines(pieces: readonly Piece[]): string[] {
  const sorted = [...pieces].sort((a, b) => b.y - a.y || a.x - b.x);
  const rows: Piece[][] = [];
  for (const piece of sorted) {
    const row = rows.at(-1);
    const anchor = row?.[0];
    // Pieces whose baselines are within half a line of each other share a line.
    if (row && anchor && Math.abs(anchor.y - piece.y) <= Math.max(anchor.height, piece.height) * 0.5) row.push(piece);
    else rows.push([piece]);
  }

  return rows
    .map((row) => {
      let line = '';
      let end = Number.NEGATIVE_INFINITY;
      for (const piece of [...row].sort((a, b) => a.x - b.x)) {
        const gap = piece.x - end;
        if (line !== '' && gap > piece.height * 0.25 && !/\s$/.test(line) && !/^\s/.test(piece.text)) line += ' ';
        line += piece.text;
        end = piece.x + piece.width;
      }
      return restoreKanji(line).trim();
    })
    .filter((line) => line !== '');
}

/**
 * The selectable text of a PDF, line by line. A PDF that is only pictures of
 * pages has no such text; that is reported, since reading it would need OCR.
 */
export async function readPdf(bytes: Uint8Array, load: () => Promise<PdfSetup>): Promise<PdfLines> {
  const { engine, cMapUrl } = await load();
  // PDF.js takes over the buffer it is given, so it gets a copy.
  const task = engine.getDocument({
    data: bytes.slice(),
    cMapUrl,
    cMapPacked: true,
    isEvalSupported: false,
    useSystemFonts: false,
    disableFontFace: true,
    verbosity: 0,
  });

  try {
    const document = await task.promise;
    if (document.numPages > MAX_PDF_PAGES) {
      throw new ImportError('tooLarge', { megabytes: 10, pages: MAX_PDF_PAGES });
    }
    const lines: string[] = [];
    const pagesWithoutText: number[] = [];
    for (let number = 1; number <= document.numPages; number += 1) {
      const page = await document.getPage(number);
      const content = await page.getTextContent();
      const pageLines = piecesToLines(content.items.map(toPiece).filter((piece): piece is Piece => piece !== null));
      if (pageLines.length === 0) pagesWithoutText.push(number);
      lines.push(...pageLines);
    }
    if (lines.length === 0) throw new ImportError('scannedPdf');
    return { lines, pagesWithoutText };
  } catch (cause) {
    if (cause instanceof ImportError) throw cause;
    const name = cause instanceof Error ? cause.name : '';
    if (name === 'PasswordException') throw new ImportError('protectedPdf');
    throw new ImportError('unreadable', { detail: cause instanceof Error ? cause.message : String(cause) });
  } finally {
    await task.destroy().catch(() => undefined);
  }
}
