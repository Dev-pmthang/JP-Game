import { isQuestionStart, startsWithLabel } from '../../core/import/textGrammar';
import { ImportError } from '../../core/import/types';

export interface DocumentLines {
  lines: string[];
  /** True when numbers or letters that Word generated had to be rebuilt from list order. */
  numberingRebuilt: boolean;
}

const BLOCKS = new Set(['P', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6']);

/**
 * Turns the HTML that Mammoth produces into lines of text.
 *
 * Word's automatic numbering ("1." or "A." that the user never typed) is not
 * part of a document's text, so list items arrive without it. It is rebuilt
 * from the list structure: nested items, and a list that directly follows a
 * question, become choices A, B, C…; other top-level items become numbered
 * questions. This restores labels only; it never decides which choice is right.
 */
export function linesFromHtml(html: string): DocumentLines {
  const body = new DOMParser().parseFromString(html, 'text/html').body;
  const lines: string[] = [];
  let numberingRebuilt = false;
  let questionNumber = 0;

  const push = (text: string): void => {
    for (const piece of text.split('\n')) {
      const line = piece.replace(/[\t\u00a0]+/g, ' ').trim();
      if (line !== '') lines.push(line);
    }
  };

  /** The text of an element without its nested lists, with line breaks kept. */
  const ownText = (element: Element): string => {
    let text = '';
    for (const node of element.childNodes) {
      if (node.nodeType === 3) text += node.textContent ?? '';
      else if (node.nodeType === 1) {
        const child = node as Element;
        if (child.tagName === 'OL' || child.tagName === 'UL') continue;
        if (child.tagName === 'BR') text += '\n';
        else text += `${ownText(child)}${BLOCKS.has(child.tagName) ? '\n' : ''}`;
      }
    }
    return text;
  };

  const walkList = (list: Element, depth: number): void => {
    const items = [...list.children].filter((child) => child.tagName === 'LI');
    const nested = items.some((item) => item.querySelector('ol, ul') !== null);
    const previous = lines.at(-1);
    const asChoices = depth > 0 || (!nested && items.length >= 2 && items.length <= 8 && previous !== undefined && isQuestionStart(previous));

    items.forEach((item, index) => {
      const text = ownText(item).trim();
      if (text !== '') {
        if (isQuestionStart(text) || startsWithLabel(text)) push(text);
        else {
          numberingRebuilt = true;
          push(asChoices ? `${String.fromCharCode(65 + index)}. ${text}` : `${++questionNumber}. ${text}`);
        }
      }
      for (const child of item.children) if (child.tagName === 'OL' || child.tagName === 'UL') walkList(child, depth + 1);
    });
  };

  const walk = (parent: Element): void => {
    for (const element of parent.children) {
      if (element.tagName === 'OL' || element.tagName === 'UL') walkList(element, 0);
      else if (BLOCKS.has(element.tagName)) push(ownText(element));
      else if (element.children.length > 0) walk(element); // tables, rows, cells
      else push(element.textContent ?? '');
    }
  };
  walk(body);

  return { lines, numberingRebuilt };
}

/** The text of a .docx file, line by line. */
export async function readDocx(bytes: Uint8Array): Promise<DocumentLines> {
  let html: string;
  try {
    const mammoth = await import('mammoth/mammoth.browser.js');
    // Mammoth takes ownership of nothing, but a copy keeps the caller's bytes detached from it.
    const result = await mammoth.convertToHtml({ arrayBuffer: bytes.slice().buffer });
    html = result.value;
  } catch (cause) {
    throw new ImportError('unreadable', { detail: cause instanceof Error ? cause.message : String(cause) });
  }
  return linesFromHtml(html);
}
