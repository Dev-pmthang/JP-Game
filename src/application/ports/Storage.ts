import type { AnswerEntry } from '../../core/progress/progress';
import type { GameConfig } from '../../core/schemas/config';
import type { BattleRecord, QuestionProgress } from '../../core/schemas/progress';
import type { QuestionSet } from '../../core/schemas/question';

/** The player's own battle configuration. Absent until they change something. */
export interface SettingsRepository {
  /** null when nothing is saved, or when what is saved is no longer valid. */
  load(): Promise<GameConfig | null>;
  save(config: GameConfig): Promise<void>;
  clear(): Promise<void>;
}

/** Battle history and per-question progress. */
export interface ProgressRepository {
  saveBattle(record: BattleRecord): Promise<void>;
  /** Newest first. */
  listBattles(): Promise<BattleRecord[]>;
  /** Adds answers to the per-question progress. `at` is an ISO 8601 time. */
  recordAnswers(entries: readonly AnswerEntry[], at: string): Promise<void>;
  listQuestionProgress(): Promise<QuestionProgress[]>;
  clear(): Promise<void>;
}

/** Question packs added by the player, kept apart from the packs shipped with the game. */
export interface QuestionPackRepository {
  list(): Promise<QuestionSet[]>;
  /** Adds the pack, or replaces the stored pack with the same id. */
  save(pack: QuestionSet): Promise<void>;
  remove(id: string): Promise<void>;
}

export interface AppStorage {
  settings: SettingsRepository;
  progress: ProgressRepository;
  questionPacks: QuestionPackRepository;
  /** false when the browser refused storage and data lasts only until the page is closed. */
  persistent: boolean;
}
