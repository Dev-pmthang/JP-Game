import type { Character } from '../schemas/character';
import { isPlayable, type PlayableQuestion, type QuestionSet } from '../schemas/question';

/**
 * The questions a character fights with: every playable question from its
 * assigned packs that passes the character's optional filter.
 */
export function questionPoolFor(character: Character, packs: readonly QuestionSet[]): PlayableQuestion[] {
  const assigned = packs.filter((pack) => character.questionSetIds.includes(pack.id));
  const filter = character.questionFilter;

  return assigned
    .flatMap((pack) => pack.questions)
    .filter(isPlayable)
    .filter((question) => {
      if (!filter) return true;
      if (filter.categories.length > 0 && !filter.categories.includes(question.category)) return false;
      return question.difficulty >= filter.minDifficulty && question.difficulty <= filter.maxDifficulty;
    });
}
