import type { Character } from '../schemas/character';
import { isPlayable, type PlayableQuestion, type QuestionSet } from '../schemas/question';

/** The playable questions of the packs, each ID once. If two packs share an ID, the first pack wins. */
export function playableQuestions(packs: readonly QuestionSet[]): PlayableQuestion[] {
  const seen = new Set<string>();
  return packs
    .flatMap((pack) => pack.questions)
    .filter(isPlayable)
    .filter((question) => {
      if (seen.has(question.id)) return false;
      seen.add(question.id);
      return true;
    });
}

/**
 * The questions a character fights with: every playable question from its
 * assigned packs, and from `extraPackIds` (packs the player added, which
 * belong to every character), that passes the character's optional filter.
 */
export function questionPoolFor(
  character: Character,
  packs: readonly QuestionSet[],
  extraPackIds: readonly string[] = [],
): PlayableQuestion[] {
  const assigned = packs.filter((pack) => character.questionSetIds.includes(pack.id) || extraPackIds.includes(pack.id));
  const filter = character.questionFilter;

  return playableQuestions(assigned).filter((question) => {
    if (!filter) return true;
    if (filter.categories.length > 0 && !filter.categories.includes(question.category)) return false;
    return question.difficulty >= filter.minDifficulty && question.difficulty <= filter.maxDifficulty;
  });
}

/** Every pack the player has: those shipped with the game, those they added, and which are switched off. */
export interface PackLibrary {
  bundled: readonly QuestionSet[];
  /** Never contains a pack with the ID of a bundled one. */
  imported: readonly QuestionSet[];
  disabledIds: readonly string[];
}

export interface PackSelection {
  packs: QuestionSet[];
  extraPackIds: string[];
  /**
   * True when the packs that are switched on hold no usable question, so the
   * bundled packs are used instead. A game must never start without questions.
   */
  fallback: boolean;
}

const enabledPacks = (library: PackLibrary): QuestionSet[] =>
  [...library.bundled, ...library.imported].filter((pack) => !library.disabledIds.includes(pack.id));

/** The packs a battle with this character draws from. */
export function selectBattlePacks(character: Character, library: PackLibrary): PackSelection {
  const packs = enabledPacks(library);
  const extraPackIds = library.imported.map((pack) => pack.id);
  if (questionPoolFor(character, packs, extraPackIds).length > 0) return { packs, extraPackIds, fallback: false };
  return { packs: [...library.bundled], extraPackIds: [], fallback: true };
}

/** The questions practice draws from: everything playable in the packs that are switched on. */
export function practiceQuestions(library: PackLibrary): { questions: PlayableQuestion[]; fallback: boolean } {
  const questions = playableQuestions(enabledPacks(library));
  if (questions.length > 0) return { questions, fallback: false };
  return { questions: playableQuestions(library.bundled), fallback: true };
}

/** Whether switching this pack off would leave one of the characters without a question. */
export function isLastUsablePack(packId: string, library: PackLibrary, characters: readonly Character[]): boolean {
  const without: PackLibrary = { ...library, disabledIds: [...library.disabledIds, packId] };
  return characters.some((character) => selectBattlePacks(character, without).fallback);
}
