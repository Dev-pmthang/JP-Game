import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { DEFAULT_LANGUAGE, isLanguage, type Language } from '../../localization';

export interface FighterSelection {
  playerId: string | null;
  opponentId: string | null;
}

interface AppState {
  language: Language;
  selection: FighterSelection;
  setLanguage(language: Language): void;
  selectPlayer(id: string): void;
  selectOpponent(id: string): void;
  clearSelection(): void;
}

/**
 * UI and application state only. Battle state lives in the core domain.
 * The language is a lightweight preference kept in LocalStorage; the fighter
 * selection lasts for the browser session.
 */
export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      language: DEFAULT_LANGUAGE,
      selection: { playerId: null, opponentId: null },
      setLanguage: (language) => set({ language }),
      selectPlayer: (playerId) => set((state) => ({ selection: { ...state.selection, playerId } })),
      selectOpponent: (opponentId) => set((state) => ({ selection: { ...state.selection, opponentId } })),
      clearSelection: () => set({ selection: { playerId: null, opponentId: null } }),
    }),
    {
      name: 'jqb.preferences',
      version: 1,
      partialize: (state) => ({ language: state.language }),
      merge: (persisted, current) => {
        const saved = (persisted ?? {}) as { language?: unknown };
        return { ...current, language: isLanguage(saved.language) ? saved.language : current.language };
      },
    },
  ),
);
