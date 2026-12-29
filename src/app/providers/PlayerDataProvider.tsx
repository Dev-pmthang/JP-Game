import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { AppStorage } from '../../application/ports/Storage';
import { recordBattle } from '../../application/use-cases/recordBattle';
import type { BattleResult } from '../../core/battle/types';
import type { AnswerEntry } from '../../core/progress/progress';
import type { GameConfig } from '../../core/schemas/config';
import { useT } from '../../localization/useT';
import { useContent } from './ContentProvider';

export interface PlayerData {
  storage: AppStorage;
  /** The configuration battles use: the player's own if they saved one, otherwise the shipped defaults. */
  config: GameConfig;
  defaults: GameConfig;
  /** Whether the player has saved a configuration of their own. */
  hasOwnConfig: boolean;
  /** Rejects if storage fails; the configuration in use does not change then. */
  saveConfig(config: GameConfig): Promise<void>;
  /** Forgets the player's configuration and returns to the shipped defaults. */
  resetConfig(): Promise<void>;
  /** Never rejects: a storage failure must not interrupt the game. It is reported through `saveFailed`. */
  recordBattle(result: BattleResult, playerId: string, opponentId: string): Promise<void>;
  /** Never rejects, for the same reason. */
  recordAnswers(entries: readonly AnswerEntry[]): Promise<void>;
  /** True after a save of progress failed, until the next one succeeds. */
  saveFailed: boolean;
}

const PlayerDataContext = createContext<PlayerData | null>(null);

interface PlayerDataProviderProps {
  /** Opens the storage to use. It must not reject: fall back to memory instead. */
  openStorage: () => Promise<AppStorage>;
  children: ReactNode;
}

interface Loaded {
  storage: AppStorage;
  saved: GameConfig | null;
}

/**
 * Opens the player's storage and reads their settings once, before any page
 * renders, so a battle never starts with the wrong configuration.
 */
export function PlayerDataProvider({ openStorage, children }: PlayerDataProviderProps) {
  const { t } = useT();
  const { config: defaults } = useContent();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const storage = await openStorage();
      // Unreadable settings are not worth blocking the game for: play with the defaults.
      const saved = await storage.settings.load().catch((cause: unknown) => {
        console.error('Saved settings could not be read.', cause);
        return null;
      });
      if (!cancelled) setLoaded({ storage, saved });
    })();
    return () => {
      cancelled = true;
    };
  }, [openStorage]);

  const storage = loaded?.storage;

  const saveConfig = useCallback(
    async (config: GameConfig) => {
      if (!storage) return;
      await storage.settings.save(config);
      setLoaded({ storage, saved: config });
    },
    [storage],
  );

  const resetConfig = useCallback(async () => {
    if (!storage) return;
    await storage.settings.clear();
    setLoaded({ storage, saved: null });
  }, [storage]);

  const guarded = useCallback(async (save: () => Promise<void>) => {
    try {
      await save();
      setSaveFailed(false);
    } catch (cause) {
      console.error('Progress could not be saved.', cause);
      setSaveFailed(true);
    }
  }, []);

  const value = useMemo<PlayerData | null>(() => {
    if (!loaded) return null;
    const { storage: opened, saved } = loaded;
    return {
      storage: opened,
      config: saved ?? defaults,
      defaults,
      hasOwnConfig: saved !== null,
      saveConfig,
      resetConfig,
      recordBattle: (result, playerId, opponentId) =>
        guarded(() => recordBattle(opened.progress, result, playerId, opponentId, new Date().toISOString())),
      recordAnswers: (entries) => guarded(() => opened.progress.recordAnswers(entries, new Date().toISOString())),
      saveFailed,
    };
  }, [loaded, defaults, saveConfig, resetConfig, guarded, saveFailed]);

  if (!value) {
    return (
      <p role="status" className="grid min-h-full place-items-center text-lg text-slate-300">
        {t.common.loading}
      </p>
    );
  }
  return <PlayerDataContext.Provider value={value}>{children}</PlayerDataContext.Provider>;
}

export function usePlayerData(): PlayerData {
  const value = useContext(PlayerDataContext);
  if (!value) throw new Error('usePlayerData must be used inside a PlayerDataProvider that has finished loading.');
  return value;
}
