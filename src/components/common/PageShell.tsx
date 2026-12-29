import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useT } from '../../localization/useT';
import { LanguageSwitch } from './LanguageSwitch';
import { StorageNotice } from './StorageNotice';
import { usePageHeading } from './usePageHeading';

interface PageShellProps {
  title: string;
  /** Where the back link goes. Omit on the main menu. */
  backTo?: string;
  children: ReactNode;
  /** Wider content area, for the arena. */
  wide?: boolean;
}

/** Shared frame for every page except the main menu: header, back link, language switch. */
export function PageShell({ title, backTo, children, wide = false }: PageShellProps) {
  const { t } = useT();
  const heading = usePageHeading(title);
  return (
    <div className={`mx-auto flex min-h-full w-full flex-col px-4 pb-8 pt-4 sm:px-6 ${wide ? 'max-w-6xl' : 'max-w-5xl'}`}>
      <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          {backTo && (
            <Link
              to={backTo}
              className="inline-flex min-h-10 items-center rounded-full px-3 text-sm font-semibold text-neon-cyan ring-1 ring-neon-cyan/40 hover:bg-neon-cyan/15"
            >
              <span aria-hidden="true" className="mr-1">
                ←
              </span>
              {t.common.back}
            </Link>
          )}
          <h1 ref={heading} tabIndex={-1} className="truncate text-2xl font-extrabold tracking-wide text-white sm:text-3xl">{title}</h1>
        </div>
        <LanguageSwitch />
      </header>
      <main className="flex flex-1 flex-col">
        <StorageNotice />
        {children}
      </main>
    </div>
  );
}
