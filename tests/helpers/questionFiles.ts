import { JSDOM } from 'jsdom';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { PickedFile, QuestionFiles } from '../../src/application/ports/QuestionFiles';
import { createQuestionFiles } from '../../src/infrastructure/importers/questionFiles';
import type { PdfEngine, PdfSetup } from '../../src/infrastructure/importers/pdf';

const root = resolve(import.meta.dirname, '../..');

/** PDF.js as it runs in Node: the same reader code, without a browser worker. */
export async function loadPdfForTests(): Promise<PdfSetup> {
  const engine = (await import('pdfjs-dist/legacy/build/pdf.mjs')) as unknown as PdfEngine;
  return { engine, cMapUrl: `${resolve(root, 'node_modules/pdfjs-dist/cmaps')}/` };
}

/** The real file reader and writer, usable in Node and in jsdom tests. */
export function questionFilesForTests(): QuestionFiles {
  // The Word reader parses HTML with the browser's DOMParser.
  if (typeof globalThis.DOMParser === 'undefined') globalThis.DOMParser = new JSDOM('').window.DOMParser;
  return createQuestionFiles(loadPdfForTests);
}

export const text = (name: string, content: string): PickedFile => ({ name, bytes: new TextEncoder().encode(content) });

export function fromDisk(path: string): PickedFile {
  const absolute = resolve(root, path);
  return { name: absolute.replace(/^.*[\\/]/, ''), bytes: new Uint8Array(readFileSync(absolute)) };
}
