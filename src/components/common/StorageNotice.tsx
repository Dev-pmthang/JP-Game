import { usePlayerData } from '../../app/providers/PlayerDataProvider';
import { useT } from '../../localization/useT';

/** Tells the player when their data is not being kept. Renders nothing when storage works. */
export function StorageNotice() {
  const { t } = useT();
  const { storage, saveFailed } = usePlayerData();
  if (storage.persistent && !saveFailed) return null;

  return (
    <p role="alert" className="mb-4 rounded-lg bg-amber-500/15 px-4 py-3 text-sm text-amber-100 ring-1 ring-amber-400/50">
      {saveFailed ? t.storage.saveFailed : t.storage.notPersistent}
    </p>
  );
}
