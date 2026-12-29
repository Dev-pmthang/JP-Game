import { createContext, useContext, type ReactNode } from 'react';
import type { QuestionFiles } from '../../application/ports/QuestionFiles';

const QuestionFilesContext = createContext<QuestionFiles | null>(null);

/** Makes the reader and writer of question files available to the pages that import and export packs. */
export function QuestionFilesProvider({ value, children }: { value: QuestionFiles; children: ReactNode }) {
  return <QuestionFilesContext.Provider value={value}>{children}</QuestionFilesContext.Provider>;
}

export function useQuestionFiles(): QuestionFiles {
  const value = useContext(QuestionFilesContext);
  if (!value) throw new Error('useQuestionFiles must be used inside a QuestionFilesProvider.');
  return value;
}
