import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { BattleResult } from '../../core/battle/types';
import { DEFAULT_LANGUAGE, isLanguage, type Language } from '../../localization';

export interface FighterSelection {
  playerId: string | null;
  opponentId: string | null;
}

/** The most recent finished battle, kept for the results screen. */
export interface FinishedBattle {
  result: BattleResult;
  playerId: string;
  opponentId: string;
  /** Absent for a battle against the computer. */
  mode?: 'versus';
}

interface AppState {
  language: Language;
  showFurigana: boolean;
  selection: FighterSelection;
  lastBattle: FinishedBattle | null;
  /** Question packs the player has switched off. */
  disabledPackIds: string[];
  setPackEnabled(id: string, enabled: boolean): void;
  setLanguage(language: Language): void;
  setShowFurigana(show: boolean): void;
  selectPlayer(id: string): void;
  selectOpponent(id: string): void;
  setLastBattle(battle: FinishedBattle | null): void;
}

/**
 * UI and application state only. Battle state lives in the core domain.
 * Language, the furigana switch and the packs switched off are lightweight
 * preferences kept in LocalStorage; the selection and the last result last for the browser session.
 */
export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      language: DEFAULT_LANGUAGE,
      showFurigana: true,
      selection: { playerId: null, opponentId: null },
      lastBattle: null,
      disabledPackIds: [],
      setPackEnabled: (id, enabled) =>
        set((state) => ({
          disabledPackIds: enabled ? state.disabledPackIds.filter((other) => other !== id) : [...new Set([...state.disabledPackIds, id])],
        })),
      setLanguage: (language) => set({ language }),
      setShowFurigana: (showFurigana) => set({ showFurigana }),
      selectPlayer: (playerId) => set((state) => ({ selection: { ...state.selection, playerId } })),
      selectOpponent: (opponentId) => set((state) => ({ selection: { ...state.selection, opponentId } })),
      setLastBattle: (lastBattle) => set({ lastBattle }),
    }),
    {
      name: 'jqb.preferences',
      version: 1,
      partialize: (state) => ({ language: state.language, showFurigana: state.showFurigana, disabledPackIds: state.disabledPackIds }),
      merge: (persisted, current) => {
        const saved = (persisted ?? {}) as { language?: unknown; showFurigana?: unknown; disabledPackIds?: unknown };
        return {
          ...current,
          language: isLanguage(saved.language) ? saved.language : current.language,
          showFurigana: typeof saved.showFurigana === 'boolean' ? saved.showFurigana : current.showFurigana,
          disabledPackIds: Array.isArray(saved.disabledPackIds)
            ? saved.disabledPackIds.filter((id): id is string => typeof id === 'string')
            : current.disabledPackIds,
        };
      },
    },
  ),
);
