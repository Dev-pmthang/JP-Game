import { questionPoolFor } from '../../core/character/questionPool';
import type { GameContent } from '../ports/ContentRepository';

/**
 * Checks that span more than one file, which the per-file schemas cannot see.
 * Returns a list of problems; an empty list means the content is usable.
 */
export function checkContent(content: GameContent): string[] {
  const problems: string[] = [];

  const packIds = new Set<string>();
  for (const pack of content.questionPacks) {
    if (packIds.has(pack.id)) problems.push(`Duplicate question pack ID "${pack.id}"`);
    packIds.add(pack.id);
  }

  for (const character of content.characters) {
    for (const packId of character.questionSetIds) {
      if (!packIds.has(packId)) {
        problems.push(`Character "${character.id}" refers to unknown question pack "${packId}"`);
      }
    }
    if (questionPoolFor(character, content.questionPacks).length === 0) {
      problems.push(`Character "${character.id}" has no playable questions`);
    }
  }

  const playable = content.characters.filter((character) => character.roles.includes('player'));
  if (playable.length < 2) problems.push('At least two playable characters are required');

  return problems;
}
