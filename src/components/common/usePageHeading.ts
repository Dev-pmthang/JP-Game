import { useEffect, useRef, type RefObject } from 'react';
import { useLocation } from 'react-router-dom';

export const APP_NAME = 'Japanese Quiz Battle';

/**
 * Names the browser tab after the page and, when the player arrives by
 * navigating inside the app, moves focus to the page heading. Without that a
 * keyboard or screen-reader user stays on a link of the page they just left.
 * Give the returned ref to the page's `h1`, which needs `tabIndex={-1}`.
 */
export function usePageHeading(title?: string): RefObject<HTMLHeadingElement | null> {
  const heading = useRef<HTMLHeadingElement>(null);
  const { key } = useLocation();

  useEffect(() => {
    document.title = title ? `${title} — ${APP_NAME}` : `日本語クイズバトル — ${APP_NAME}`;
  }, [title]);

  useEffect(() => {
    // The first page of a visit has the key "default": the browser's own focus handling is right there.
    if (key !== 'default') heading.current?.focus();
    // Once per page, not again when the address changes within it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return heading;
}
