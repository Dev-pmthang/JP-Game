import { Fragment, type ReactNode } from 'react';
import { hasFuriganaMarkup, parseFurigana } from '../../core/util/furigana';

interface JapaneseTextProps {
  /** The plain Japanese text. */
  text: string;
  /** The same text annotated as `漢字[かんじ]`. Used only when `showFurigana` is on. */
  furigana?: string;
  showFurigana?: boolean;
  className?: string;
}

const BLANK = /(_{2,})/;

/** Fill-in-the-blank markers (`___`) are drawn as an underlined gap. */
function withBlanks(text: string, keyPrefix: string): ReactNode[] {
  return text.split(BLANK).map((part, index) =>
    BLANK.test(part) ? (
      <span key={`${keyPrefix}-${index}`} className="blank" role="img" aria-label="＿＿" />
    ) : (
      <Fragment key={`${keyPrefix}-${index}`}>{part}</Fragment>
    ),
  );
}

/**
 * Renders Japanese with `lang="ja"` (so shared Han characters use Japanese
 * glyph forms) and, when asked, readings above the kanji with <ruby>.
 */
export function JapaneseText({ text, furigana, showFurigana = true, className }: JapaneseTextProps) {
  const annotated = showFurigana && furigana && hasFuriganaMarkup(furigana) ? furigana : null;

  return (
    <span lang="ja" className={className}>
      {annotated
        ? parseFurigana(annotated).map((segment, index) =>
            segment.reading ? (
              <ruby key={index}>
                {segment.text}
                <rp>(</rp>
                <rt>{segment.reading}</rt>
                <rp>)</rp>
              </ruby>
            ) : (
              <Fragment key={index}>{withBlanks(segment.text, String(index))}</Fragment>
            ),
          )
        : withBlanks(text, 'plain')}
    </span>
  );
}
