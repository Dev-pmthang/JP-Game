import { describe, expect, it } from 'vitest';
import type { GameContent } from '../../src/application/ports/ContentRepository';
import { checkContent } from '../../src/application/services/checkContent';
import { questionPoolFor } from '../../src/core/character/questionPool';
import { CharacterSchema, type Character } from '../../src/core/schemas/character';
import { QuestionSetSchema, type QuestionSet } from '../../src/core/schemas/question';
import { makeConfig, makeQuestions } from './helpers/battleFixture';

function character(id: string, overrides: Record<string, unknown> = {}): Character {
  return CharacterSchema.parse({
    schemaVersion: 1,
    id,
    name: id,
    level: 'N5',
    questionSetIds: ['pack_a'],
    skills: [{ id: 'hit', name: 'Hit', element: 'slash' }],
    visual: { palette: { primary: '#ff0000', secondary: '#00ff00', glow: '#0000ff' } },
    ...overrides,
  });
}

function pack(id: string, questions: unknown[]): QuestionSet {
  return QuestionSetSchema.parse({ schemaVersion: 1, id, name: id, level: 'N5', questions });
}

const mixed = [
  ...makeQuestions(2).map((question, index) => ({ ...question, id: `G${index}`, category: 'grammar', difficulty: 1 })),
  ...makeQuestions(2).map((question, index) => ({ ...question, id: `K${index}`, category: 'kanji', difficulty: 3 })),
  { ...makeQuestions(1)[0], id: 'V0', category: 'vocabulary', difficulty: 5 },
  { ...makeQuestions(1)[0], id: 'REVIEW', status: 'needs_review', correctAnswer: undefined },
];

describe('question pool for a character', () => {
  const packs = [pack('pack_a', mixed), pack('pack_b', makeQuestions(3))];
  const ids = (who: Character) => questionPoolFor(who, packs).map((question) => question.id);

  it('takes every playable question from the assigned packs only', () => {
    expect(ids(character('a'))).toEqual(['G0', 'G1', 'K0', 'K1', 'V0']);
    expect(ids(character('b', { questionSetIds: ['pack_b'] }))).toEqual(['Q1', 'Q2', 'Q3']);
    expect(ids(character('c', { questionSetIds: ['pack_a', 'pack_b'] }))).toHaveLength(8);
    expect(ids(character('d', { questionSetIds: ['pack_missing'] }))).toEqual([]);
  });

  it('applies the category and difficulty filter', () => {
    expect(ids(character('a', { questionFilter: { categories: ['kanji', 'vocabulary'] } }))).toEqual(['K0', 'K1', 'V0']);
    expect(ids(character('a', { questionFilter: { minDifficulty: 2, maxDifficulty: 4 } }))).toEqual(['K0', 'K1']);
    expect(ids(character('a', { questionFilter: { categories: ['grammar'], minDifficulty: 2 } }))).toEqual([]);
    expect(ids(character('a', { questionFilter: {} }))).toHaveLength(5);
  });
});

describe('cross-file content checks', () => {
  const content = (overrides: Partial<GameContent> = {}): GameContent => ({
    contentVersion: 'test',
    config: makeConfig(),
    characters: [character('a'), character('b')],
    questionPacks: [pack('pack_a', makeQuestions(3))],
    ...overrides,
  });

  it('accepts consistent content', () => {
    expect(checkContent(content())).toEqual([]);
  });

  it('reports duplicate packs, unknown packs, empty pools and too few fighters', () => {
    expect(checkContent(content({ questionPacks: [pack('pack_a', makeQuestions(3)), pack('pack_a', makeQuestions(1))] }))).toContain(
      'Duplicate question pack ID "pack_a"',
    );

    const stray = checkContent(content({ characters: [character('a'), character('b', { questionSetIds: ['nope'] })] }));
    expect(stray).toContain('Character "b" refers to unknown question pack "nope"');
    expect(stray).toContain('Character "b" has no playable questions');

    const filtered = character('b', { questionFilter: { categories: ['listening'] } });
    expect(checkContent(content({ characters: [character('a'), filtered] }))).toEqual(['Character "b" has no playable questions']);

    const enemyOnly = character('b', { roles: ['enemy'] });
    expect(checkContent(content({ characters: [character('a'), enemyOnly] }))).toEqual([
      'At least two playable characters are required',
    ]);
  });
});
