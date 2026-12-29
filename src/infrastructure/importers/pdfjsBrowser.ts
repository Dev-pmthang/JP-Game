import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { PdfEngine, PdfSetup } from './pdf';

/** Loads PDF.js in the browser. It is large, so this happens only when a PDF is imported. */
export async function loadPdfjs(): Promise<PdfSetup> {
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
  return {
    engine: pdfjs as unknown as PdfEngine,
    // Absolute, because the worker resolves it and lives in another folder. Copied there by vite.config.ts.
    cMapUrl: new URL('pdfjs/cmaps/', document.baseURI).href,
  };
}
