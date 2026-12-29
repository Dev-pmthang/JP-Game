import { useEffect } from 'react';
import { HashRouter } from 'react-router-dom';
import type { ContentRepository } from '../application/ports/ContentRepository';
import { useAppStore } from '../application/store/appStore';
import { ContentProvider } from './providers/ContentProvider';
import { AppRoutes } from './router/AppRoutes';

interface AppProps {
  repository: ContentRepository;
}

/** Keeps the document language in step with the interface language. */
function useDocumentLanguage(): void {
  const language = useAppStore((state) => state.language);
  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);
}

export function App({ repository }: AppProps) {
  useDocumentLanguage();
  return (
    <ContentProvider repository={repository}>
      {/* Hash routing needs no server rewrite rules, so any static host works. */}
      <HashRouter>
        <AppRoutes />
      </HashRouter>
    </ContentProvider>
  );
}
