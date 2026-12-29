import { useEffect } from 'react';
import { HashRouter } from 'react-router-dom';
import type { ContentRepository } from '../application/ports/ContentRepository';
import type { QuestionFiles } from '../application/ports/QuestionFiles';
import type { AppStorage } from '../application/ports/Storage';
import { useAppStore } from '../application/store/appStore';
import { ContentProvider } from './providers/ContentProvider';
import { PlayerDataProvider } from './providers/PlayerDataProvider';
import { QuestionFilesProvider } from './providers/QuestionFilesProvider';
import { AppRoutes } from './router/AppRoutes';

interface AppProps {
  repository: ContentRepository;
  /** Opens the player's storage. Must not reject: fall back to memory instead. */
  openStorage: () => Promise<AppStorage>;
  /** Reads question files for import and writes packs for export. */
  questionFiles: QuestionFiles;
}

/** Keeps the document language in step with the interface language. */
function useDocumentLanguage(): void {
  const language = useAppStore((state) => state.language);
  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);
}

export function App({ repository, openStorage, questionFiles }: AppProps) {
  useDocumentLanguage();
  return (
    <ContentProvider repository={repository}>
      {/* Hash routing needs no server rewrite rules, so any static host works. */}
      <PlayerDataProvider openStorage={openStorage}>
        <QuestionFilesProvider value={questionFiles}>
          <HashRouter>
            <AppRoutes />
          </HashRouter>
        </QuestionFilesProvider>
      </PlayerDataProvider>
    </ContentProvider>
  );
}
