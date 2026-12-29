/**
 * Furigana notation: a run of kanji followed by its reading in square brackets,
 * e.g. `学校[がっこう]に行[い]きます`. Parsed into segments the UI renders with <ruby>.
 */
export interface FuriganaSegment {
  text: string;
  reading?: string;
}

// Kanji (CJK unified + extension A + compatibility) and the iteration marks 々 〆 ヶ.
const PATTERN = '([\\u3400-\\u4DBF\\u4E00-\\u9FFF\\uF900-\\uFAFF々〆ヶ]+)\\[([^\\]]+)\\]';
// Two instances on purpose: a global pattern remembers where its last search
// stopped, so the yes/no check must not share one with the parser.
const ANNOTATED = new RegExp(PATTERN, 'g');
const HAS_ANNOTATION = new RegExp(PATTERN);

export function parseFurigana(source: string): FuriganaSegment[] {
  const segments: FuriganaSegment[] = [];
  let cursor = 0;
  for (const match of source.matchAll(ANNOTATED)) {
    const start = match.index;
    if (start > cursor) segments.push({ text: source.slice(cursor, start) });
    segments.push({ text: match[1] as string, reading: match[2] as string });
    cursor = start + match[0].length;
  }
  if (cursor < source.length) segments.push({ text: source.slice(cursor) });
  return segments;
}

/** The text with all readings removed. */
export function stripFurigana(source: string): string {
  return source.replace(ANNOTATED, '$1');
}

/** True when the string contains at least one `漢字[よみ]` annotation. */
export function hasFuriganaMarkup(source: string): boolean {
  return HAS_ANNOTATION.test(source);
}
