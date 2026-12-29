import { useMemo } from 'react';
import { useContent } from '../../app/providers/ContentProvider';
import { usePlayerData } from '../../app/providers/PlayerDataProvider';
import { useAppStore } from '../../application/store/appStore';
import type { PackLibrary } from '../../core/character/questionPool';

/** The packs shipped with the game, the packs the player added, and which of them are switched off. */
export function usePackLibrary(): PackLibrary {
  const { questionPacks: bundled } = useContent();
  const { importedPacks: imported } = usePlayerData();
  const disabledIds = useAppStore((state) => state.disabledPackIds);
  return useMemo(() => ({ bundled, imported, disabledIds }), [bundled, imported, disabledIds]);
}
