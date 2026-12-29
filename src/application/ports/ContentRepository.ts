import type { Character } from '../../core/schemas/character';
import type { GameConfig } from '../../core/schemas/config';
import type { QuestionSet } from '../../core/schemas/question';

/** Everything the game needs to offer a battle. Always validated before it reaches the UI. */
export interface GameContent {
  contentVersion: string;
  /** The default battle configuration shipped with the game. */
  config: GameConfig;
  characters: Character[];
  questionPacks: QuestionSet[];
}

/**
 * Where content comes from. The MVP reads static JSON shipped with the site;
 * a later implementation can merge in packs stored in IndexedDB or on a server.
 */
export interface ContentRepository {
  loadContent(): Promise<GameContent>;
}
