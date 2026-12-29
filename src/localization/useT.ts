import { useAppStore } from '../application/store/appStore';
import { dictionaries, type Dictionary, type Language } from './index';

/** The dictionary for the current interface language, plus the language code. */
export function useT(): { t: Dictionary; language: Language } {
  const language = useAppStore((state) => state.language);
  return { t: dictionaries[language], language };
}
