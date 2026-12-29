import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { ContentRepository, GameContent } from '../../application/ports/ContentRepository';
import { NeonButton } from '../../components/common/NeonButton';
import { useT } from '../../localization/useT';

type LoadState =
  | { status: 'loading' }
  | { status: 'ready'; content: GameContent }
  | { status: 'error'; message: string };

const ContentContext = createContext<GameContent | null>(null);

interface ContentProviderProps {
  repository: ContentRepository;
  children: ReactNode;
}

/**
 * Loads and validates the game content once, then makes it available to every
 * page. Pages only render when the content is known to be valid.
 */
export function ContentProvider({ repository, children }: ContentProviderProps) {
  const { t } = useT();
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    repository
      .loadContent()
      .then((content) => {
        if (!cancelled) setState({ status: 'ready', content });
      })
      .catch((cause: unknown) => {
        console.error(cause);
        if (!cancelled) setState({ status: 'error', message: cause instanceof Error ? cause.message : String(cause) });
      });
    return () => {
      cancelled = true;
    };
  }, [repository, attempt]);

  const retry = useCallback(() => {
    setState({ status: 'loading' });
    setAttempt((value) => value + 1);
  }, []);

  if (state.status === 'loading') {
    return (
      <p role="status" className="grid min-h-full place-items-center text-lg text-slate-300">
        {t.common.loading}
      </p>
    );
  }

  if (state.status === 'error') {
    return (
      <div role="alert" className="mx-auto grid min-h-full max-w-xl place-content-center gap-4 p-6">
        <h1 className="text-2xl font-bold text-neon-pink">{t.error.contentTitle}</h1>
        <p className="text-slate-300">{t.error.contentHint}</p>
        <pre className="panel max-h-64 overflow-auto whitespace-pre-wrap rounded-lg p-4 text-sm text-slate-200">
          {state.message}
        </pre>
        <NeonButton onClick={retry} className="justify-self-start">
          {t.error.retry}
        </NeonButton>
      </div>
    );
  }

  return <ContentContext.Provider value={state.content}>{children}</ContentContext.Provider>;
}

export function useContent(): GameContent {
  const content = useContext(ContentContext);
  if (!content) throw new Error('useContent must be used inside a ContentProvider that has finished loading.');
  return content;
}
