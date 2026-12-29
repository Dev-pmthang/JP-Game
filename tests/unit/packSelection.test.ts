import { describe, expect, it } from 'vitest';
import {
  isLastUsablePack,
  playableQuestions,
  practiceQuestions,
  questionPoolFor,
  selectBattlePacks,
  type PackLibrary,
} from '../../src/core/character/questionPool';
import { suggestPackId } from '../../src/core/import/validate';
import { CharacterSchema } from '../../src/core/schemas/character';
import { QuestionSetSchema, type QuestionSet } from '../../src/core/schemas/question';

const question = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  level: 'N5',
  category: 'vocabulary',
  question: `question ${id}`,
  answers: ['a', 'b', 'c', 'd'].map((text, index) => ({ id: 'ABCD'[index], text })),
  correctAnswer: 'A',
  ...extra,
});
const pack = (id: string, questions: unknown[]): QuestionSet =>
  QuestionSetSchema.parse({ schemaVersion: 1, id, name: id, level: 'N5', questions });

const fighter = CharacterSchema.parse({
  schemaVersion: 1,
  id: 'akari',
  name: 'Akari',
  level: 'N5',
  questionSetIds: ['bundled'],
  skills: [{ id: 's', name: 'S', element: 'fire' }],
  visual: { palette: { primary: '#000000', secondary: '#111111', glow: '#222222' } },
});

const bundled = pack('bundled', [question('b1'), question('b2')]);
const other = pack('other-bundled', [question('o1')]);
const mine = pack('mine', [question('m1'), question('m2', { correctAnswer: undefined, status: 'needs_review' }), question('b1', { question: 'a copy' })]);
const library = (disabledIds: string[] = [], imported: QuestionSet[] = [mine]): PackLibrary => ({ bundled: [bundled, other], imported, disabledIds });
const ids = (questions: { id: string }[]): string[] => questions.map((item) => item.id);

describe('choosing the questions for a game', () => {
  it("a fighter uses its own packs and every pack the player added, but not other fighters' packs", () => {
    const selection = selectBattlePacks(fighter, library());
    expect(selection.fallback).toBe(false);
    expect(ids(questionPoolFor(fighter, selection.packs, selection.extraPackIds))).toEqual(['b1', 'b2', 'm1']);
  });

  it('asks a question ID once, from the first pack that has it, and never an unanswered question', () => {
    expect(ids(playableQuestions([bundled, mine]))).toEqual(['b1', 'b2', 'm1']);
    expect(playableQuestions([mine, bundled]).map((item) => [item.id, item.question])).toEqual([
      ['m1', 'question m1'],
      ['b1', 'a copy'],
      ['b2', 'question b2'],
    ]);
  });

  it('leaves out packs that are switched off', () => {
    const selection = selectBattlePacks(fighter, library(['bundled']));
    expect(selection.fallback).toBe(false);
    expect(ids(questionPoolFor(fighter, selection.packs, selection.extraPackIds))).toEqual(['m1', 'b1']);
    expect(ids(practiceQuestions(library(['bundled', 'other-bundled'])).questions)).toEqual(['m1', 'b1']);
  });

  it('falls back to the bundled packs rather than start a game without questions', () => {
    const battle = selectBattlePacks(fighter, library(['bundled', 'mine']));
    expect(battle).toMatchObject({ fallback: true, extraPackIds: [] });
    expect(ids(questionPoolFor(fighter, battle.packs, battle.extraPackIds))).toEqual(['b1', 'b2']);

    const practice = practiceQuestions(library(['bundled', 'other-bundled', 'mine']));
    expect(practice.fallback).toBe(true);
    expect(ids(practice.questions)).toEqual(['b1', 'b2', 'o1']);
  });

  it("applies the fighter's filter to imported questions too", () => {
    const picky = { ...fighter, questionFilter: { categories: ['kanji' as const], minDifficulty: 1, maxDifficulty: 5 } };
    const kanji = pack('kanji', [question('k1', { category: 'kanji' }), question('k2')]);
    const selection = selectBattlePacks(picky, library([], [kanji]));
    expect(ids(questionPoolFor(picky, selection.packs, selection.extraPackIds))).toEqual(['k1']);
  });

  it('knows when a pack is the last one a fighter can use', () => {
    expect(isLastUsablePack('bundled', library(), [fighter])).toBe(false);
    expect(isLastUsablePack('bundled', library([], []), [fighter])).toBe(true);
    expect(isLastUsablePack('mine', library(['bundled']), [fighter])).toBe(true);
    // A pack with nothing playable cannot stand in for one that has.
    const empty = pack('empty', [question('e1', { correctAnswer: undefined, status: 'needs_review' })]);
    expect(isLastUsablePack('bundled', library([], [empty]), [fighter])).toBe(true);
  });
});

describe('suggesting a pack ID from a file name', () => {
  it.each([
    ['Đề thi N5 (1).docx', 'de-thi-n5-1'],
    ['my_pack-2.csv', 'my_pack-2'],
    ['問題集.pdf', 'pack'],
    ['...json', 'pack'],
    ['Ünïcode Ñame.xlsx', 'unicode-name'],
  ])('%s → %s', (fileName, id) => {
    expect(suggestPackId(fileName, new Set())).toBe(id);
  });

  it('avoids the IDs of bundled packs', () => {
    expect(suggestPackId('bundled.csv', new Set(['bundled']))).toBe('bundled-2');
    expect(suggestPackId('bundled.csv', new Set(['bundled', 'bundled-2']))).toBe('bundled-3');
  });
});
