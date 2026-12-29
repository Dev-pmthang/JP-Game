import type { AppStorage } from '../../application/ports/Storage';
import { applyAnswer } from '../../core/progress/progress';
import type { GameConfig } from '../../core/schemas/config';
import type { BattleRecord, QuestionProgress } from '../../core/schemas/progress';
import type { QuestionSet } from '../../core/schemas/question';

/**
 * Storage that lives only as long as the page. Used when the browser refuses
 * IndexedDB (some private modes, blocked site data), and in tests.
 */
export function createMemoryStorage(): AppStorage {
  let config: GameConfig | null = null;
  let battles: BattleRecord[] = [];
  let nextId = 1;
  const progress = new Map<string, QuestionProgress>();
  const packs = new Map<string, QuestionSet>();

  return {
    persistent: false,
    settings: {
      load: async () => config,
      save: async (next) => {
        config = structuredClone(next);
      },
      clear: async () => {
        config = null;
      },
    },
    progress: {
      saveBattle: async (record) => {
        battles.push({ ...record, id: nextId++ });
      },
      listBattles: async () => [...battles].reverse(),
      recordAnswers: async (entries, at) => {
        for (const entry of entries) progress.set(entry.questionId, applyAnswer(progress.get(entry.questionId), entry, at));
      },
      listQuestionProgress: async () => [...progress.values()],
      clear: async () => {
        battles = [];
        progress.clear();
      },
    },
    questionPacks: {
      list: async () => [...packs.values()],
      save: async (pack) => {
        packs.set(pack.id, structuredClone(pack));
      },
      remove: async (id) => {
        packs.delete(id);
      },
    },
  };
}
