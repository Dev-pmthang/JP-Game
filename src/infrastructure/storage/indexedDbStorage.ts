import Dexie, { type DexieOptions, type Table } from 'dexie';
import type { AppStorage } from '../../application/ports/Storage';
import { applyAnswer } from '../../core/progress/progress';
import { GameConfigSchema, type GameConfig } from '../../core/schemas/config';
import { BattleRecordSchema, QuestionProgressSchema, type BattleRecord, type QuestionProgress } from '../../core/schemas/progress';
import { QuestionSetSchema, type QuestionSet } from '../../core/schemas/question';
import type { z } from 'zod';
import { createMemoryStorage } from './memoryStorage';

export const DATABASE_NAME = 'japanese-quiz-battle';
const SETTINGS_KEY = 'config';

interface SettingRow {
  key: string;
  value: unknown;
}

class GameDatabase extends Dexie {
  settings!: Table<SettingRow, string>;
  battles!: Table<BattleRecord, number>;
  questionProgress!: Table<QuestionProgress, string>;
  questionPacks!: Table<QuestionSet, string>;

  constructor(options?: DexieOptions) {
    super(DATABASE_NAME, options);
    // Only indexed fields are listed. Changing this needs a new version() with an upgrade step.
    this.version(1).stores({
      settings: 'key',
      battles: '++id, finishedAt',
      questionProgress: 'questionId',
      questionPacks: 'id',
    });
  }
}

/** Keeps the rows that are still valid; a damaged row must not take the page down with it. */
function onlyValid<S extends z.ZodType>(schema: S, rows: unknown[]): z.output<S>[] {
  return rows.flatMap((row) => {
    const parsed = schema.safeParse(row);
    return parsed.success ? [parsed.data] : [];
  });
}

/** Storage in the browser's IndexedDB. It stays on this device and in this browser only. */
export function createIndexedDbStorage(options?: DexieOptions): AppStorage & { close(): void } {
  const db = new GameDatabase(options);

  return {
    persistent: true,
    close: () => db.close(),
    settings: {
      async load(): Promise<GameConfig | null> {
        const row = await db.settings.get(SETTINGS_KEY);
        if (!row) return null;
        const parsed = GameConfigSchema.safeParse(row.value);
        return parsed.success ? parsed.data : null;
      },
      async save(config) {
        await db.settings.put({ key: SETTINGS_KEY, value: config });
      },
      async clear() {
        await db.settings.delete(SETTINGS_KEY);
      },
    },
    progress: {
      async saveBattle(record) {
        // The id is assigned by the database.
        const row = { ...record };
        delete row.id;
        await db.battles.add(row);
      },
      async listBattles() {
        return onlyValid(BattleRecordSchema, await db.battles.orderBy('id').reverse().toArray());
      },
      async recordAnswers(entries, at) {
        // One transaction: either every answer of a battle is counted, or none.
        await db.transaction('rw', db.questionProgress, async () => {
          for (const entry of entries) {
            const stored = QuestionProgressSchema.safeParse(await db.questionProgress.get(entry.questionId));
            await db.questionProgress.put(applyAnswer(stored.success ? stored.data : undefined, entry, at));
          }
        });
      },
      async listQuestionProgress() {
        return onlyValid(QuestionProgressSchema, await db.questionProgress.toArray());
      },
      async clear() {
        await db.transaction('rw', db.battles, db.questionProgress, async () => {
          await db.battles.clear();
          await db.questionProgress.clear();
        });
      },
    },
    questionPacks: {
      async list() {
        return onlyValid(QuestionSetSchema, await db.questionPacks.toArray());
      },
      async save(pack) {
        await db.questionPacks.put(pack);
      },
      async remove(id) {
        await db.questionPacks.delete(id);
      },
    },
  };
}

/**
 * Opens browser storage, or falls back to memory when the browser refuses it.
 * The game must stay playable either way; `persistent` tells the UI which it got.
 */
export async function openStorage(options?: DexieOptions): Promise<AppStorage> {
  try {
    const storage = createIndexedDbStorage(options);
    // A read forces the database open, so a refusal shows up here and not mid-game.
    await storage.settings.load();
    return storage;
  } catch (cause) {
    console.warn('Browser storage is unavailable; progress will not be kept after this page is closed.', cause);
    return createMemoryStorage();
  }
}
