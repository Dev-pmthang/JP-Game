import type { Character } from '../schemas/character';
import { localize, type LocalizedText } from '../schemas/localized';

export interface FighterGroup {
  /** Missing for fighters that name no group. */
  name?: LocalizedText;
  fighters: Character[];
}

/**
 * Sorts fighters into the groups they name, in the order the groups first
 * appear. Fighters keep their order inside a group. Fighters without a group
 * form one group of their own.
 */
export function groupFighters(characters: readonly Character[]): FighterGroup[] {
  const groups = new Map<string, FighterGroup>();
  for (const character of characters) {
    const key = character.group ? localize(character.group, 'en') : '';
    let group = groups.get(key);
    if (!group) {
      group = character.group ? { name: character.group, fighters: [] } : { fighters: [] };
      groups.set(key, group);
    }
    group.fighters.push(character);
  }
  return [...groups.values()];
}
