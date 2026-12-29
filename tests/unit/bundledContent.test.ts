import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { GameContent } from '../../src/application/ports/ContentRepository';
import { checkContent } from '../../src/application/services/checkContent';
import { isSkillEffectName } from '../../src/core/character/skillEffects';
import { planSpriteSheet } from '../../src/core/character/spriteClips';
import { questionPoolFor } from '../../src/core/character/questionPool';
import { groupFighters } from '../../src/core/character/groups';
import { CharacterListSchema, CUTOUT_RIG } from '../../src/core/schemas/character';
import { localize } from '../../src/core/schemas/localized';
import { GameConfigSchema } from '../../src/core/schemas/config';
import { ContentManifestSchema } from '../../src/core/schemas/manifest';
import { isPlayable, QuestionSetSchema } from '../../src/core/schemas/question';
import { parseOrThrow } from '../../src/core/schemas/validate';
import { parseFurigana, stripFurigana } from '../../src/core/util/furigana';
import { planArena, RIGS } from '../../src/game/arena/plan';

const publicDir = resolve(import.meta.dirname, '../../public');
const readJson = (path: string): unknown => JSON.parse(readFileSync(resolve(publicDir, path), 'utf8'));

const manifest = parseOrThrow(ContentManifestSchema, readJson('data/manifest.json'), 'manifest');
const content: GameContent = {
  contentVersion: manifest.contentVersion,
  config: parseOrThrow(GameConfigSchema, readJson(manifest.config), manifest.config),
  characters: parseOrThrow(CharacterListSchema, readJson(manifest.characters), manifest.characters),
  questionPacks: manifest.questionPacks.map((path) => parseOrThrow(QuestionSetSchema, readJson(path), path)),
};
const questions = content.questionPacks.flatMap((pack) => pack.questions);

const JAPANESE = /[\u3040-\u30FF\u4E00-\u9FFF]/;
const KANA_ONLY = /^[\u3040-\u30FFー]+$/;

describe('bundled content', () => {
  it('gives every fighter an ordinary move and a special move, each with a drawing the stage has', () => {
    for (const character of content.characters) {
      expect(character.skills.some((skill) => skill.trigger === 'normal'), character.id).toBe(true);
      expect(character.skills.some((skill) => skill.trigger === 'critical'), character.id).toBe(true);
      for (const skill of character.skills) {
        expect(isSkillEffectName(skill.effect), character.id + ' ' + skill.id).toBe(true);
        expect(typeof skill.name === 'string' ? '' : skill.name.ja, skill.id).toMatch(JAPANESE);
      }
    }
  });

  it('gives every fighter a jointed painting the arena has a rig for, and the arena its layers', () => {
    const [momo, yuki] = content.characters;
    if (!momo || !yuki) throw new Error('Two fighters are bundled');
    for (const character of content.characters) {
      const { rig, arenaLayers } = character.visual;
      expect(rig && (RIGS.has(rig.key) || rig.key === CUTOUT_RIG), character.id).toBe(true);
      for (const file of [rig?.layers, rig?.relief, ...['far', 'gate', 'trees', 'lamps'].map((layer) => `${arenaLayers}/${layer}.webp`)]) {
        expect(existsSync(resolve(publicDir, file ?? '')), character.id + ' ' + file).toBe(true);
      }
    }
    // Any pairing can be staged, including a fighter against herself.
    for (const [left, right] of [[momo, yuki], [yuki, momo], [momo, momo], [yuki, yuki]] as const) {
      const plan = planArena({ left: left.visual, right: right.visual });
      expect(plan?.layers).toBe('backgrounds/shrine');
      expect([plan?.fighters.left.rig, plan?.fighters.right.rig]).toEqual([RIGS.get(left.id), RIGS.get(right.id)]);
    }
  });

  it('ships the two jointed fighters and the twenty stage fighters, four to a stage', () => {
    expect(content.characters).toHaveLength(22);
    const groups = groupFighters(content.characters);
    expect(groups.map((group) => [group.name ? localize(group.name, 'vi') : '', group.fighters.length])).toEqual([
      ['Đền Hoàng Hôn', 2],
      ['Vườn Anh Đào', 4],
      ['Bến Trăng', 4],
      ['Rừng Linh Thú', 4],
      ['Thành Lôi Hỏa', 4],
      ['Điện Tinh Tú', 4],
    ]);
    // The last fighter of each stage is its boss.
    for (const group of groups.slice(1)) {
      expect(group.fighters.map((fighter) => fighter.roles.includes('boss'))).toEqual([false, false, false, true]);
    }
  });

  it('gives every stage fighter a painting in one piece, pictures of its moves, and a move of each tier', () => {
    const stageFighters = content.characters.filter((character) => character.visual.rig?.key === CUTOUT_RIG);
    expect(stageFighters).toHaveLength(20);
    for (const character of stageFighters) {
      const { portrait, fullBody, arena, rig, cutIns } = character.visual;
      for (const file of [portrait, fullBody, arena, rig?.layers, rig?.relief, cutIns?.skill, cutIns?.ultimate]) {
        expect(file, character.id).toBeTruthy();
        expect(existsSync(resolve(publicDir, file ?? '')), character.id + ' ' + file).toBe(true);
      }
      expect(rig?.cutout, character.id).toBeDefined();
      expect(character.skills.map((skill) => skill.trigger), character.id).toEqual(['normal', 'critical', 'ultimate', 'finisher']);
      expect(new Set(character.skills.map((skill) => skill.id)).size).toBe(4);
      // Without WebGL the fighter is drawn by code, which needs no sheet.
      expect(character.visual.type).toBe('procedural');
      // Any stage fighter can meet either original, itself or another stage fighter, on either side.
      const momo = content.characters[0];
      const other = stageFighters[(stageFighters.indexOf(character) + 7) % stageFighters.length];
      if (!momo || !other) throw new Error('Missing fighters');
      for (const [left, right] of [[character, momo], [momo, character], [character, character], [character, other]] as const) {
        const plan = planArena({ left: left.visual, right: right.visual });
        expect(plan, left.id + ' v ' + right.id).not.toBeNull();
      }
      const plan = planArena({ left: character.visual, right: character.visual });
      expect(plan?.fighters.left.rig).toBe(rig?.cutout?.way === 'slash' ? 0 : 1);
      expect(plan?.fighters.left.cutout).toEqual(rig?.cutout);
    }
    expect(new Set(content.characters.flatMap((character) => character.skills.map((skill) => skill.id))).size).toBe(88);
  });

  it('gives the two jointed fighters pictures, a sheet of poses that plays, an arena, and a move of each tier', () => {
    for (const character of content.characters.slice(0, 2)) {
      const { portrait, fullBody, sheet, arena } = character.visual;
      for (const file of [portrait, fullBody, sheet, arena]) {
        expect(file, character.id).toBeTruthy();
        expect(existsSync(resolve(publicDir, file ?? '')), character.id + ' ' + file).toBe(true);
      }
      const plan = planSpriteSheet(character.visual);
      expect(plan, character.id).not.toBeNull();
      expect([...(plan?.supplied ?? [])].sort()).toEqual(['attack', 'defeat', 'hit', 'idle', 'skill']);
      expect(character.visual.framing).toBe('bust');
      expect(character.skills.map((skill) => skill.trigger)).toEqual(['normal', 'critical', 'ultimate', 'finisher']);
      for (const skill of character.skills) expect(isSkillEffectName(skill.effect), skill.id).toBe(true);
    }
    // The two fighters share one sheet, three frames each, and never the same frame.
    // The sheet is what the sprite stage falls back to; the jointed arena uses the paintings below.
    const frames = content.characters.slice(0, 2).map((character) => planSpriteSheet(character.visual)?.clips.idle.start);
    expect(frames).toEqual([0, 3]);
  });

  it('turns the special move on and random critical hits off', () => {
    expect(content.config.damage.specialEvery).toBe(3);
    expect(content.config.damage.criticalChance).toBe(0);
  });

  it('passes every cross-file check', () => {
    expect(checkContent(content)).toEqual([]);
  });

  it('ships at least 20 playable N5 questions', () => {
    const playable = questions.filter((question) => question.level === 'N5' && isPlayable(question));
    expect(playable.length).toBeGreaterThanOrEqual(20);
  });

  it('covers grammar, vocabulary and kanji', () => {
    const categories = new Set(questions.map((question) => question.category));
    expect([...categories].sort()).toEqual(['grammar', 'kanji', 'vocabulary']);
  });

  it('ships at least two playable fighters, each with questions', () => {
    const players = content.characters.filter((character) => character.roles.includes('player'));
    expect(players.length).toBeGreaterThanOrEqual(2);
    for (const character of players) {
      expect(questionPoolFor(character, content.questionPacks).length).toBeGreaterThanOrEqual(20);
    }
  });

  describe.each(questions.map((question) => [question.id, question] as const))('question %s', (_id, question) => {
    it('has Japanese text and four distinct choices', () => {
      expect(question.question).toMatch(JAPANESE);
      expect(new Set(question.answers.map((answer) => answer.text)).size).toBe(4);
    });

    it('has furigana that matches the question text, with kana-only readings', () => {
      if (!question.furigana) return;
      expect(stripFurigana(question.furigana)).toBe(question.question);
      for (const segment of parseFurigana(question.furigana)) {
        if (segment.reading) expect(segment.reading).toMatch(KANA_ONLY);
      }
    });

    it('has a Vietnamese and an English translation and explanation', () => {
      for (const field of [question.translation, question.explanation]) {
        expect(field).toBeTypeOf('object');
        if (typeof field !== 'object') continue;
        expect(field.vi?.trim()).toBeTruthy();
        expect(field.en?.trim()).toBeTruthy();
      }
    });
  });

  it('ships a default configuration that states every setting explicitly and matches the schema defaults', () => {
    const raw = readJson(manifest.config);
    expect(raw).toEqual(content.config);
    expect(content.config).toEqual(GameConfigSchema.parse({}));
  });

  it('spreads the correct answer across all four positions', () => {
    const positions = new Set(questions.map((question) => question.correctAnswer));
    expect([...positions].sort()).toEqual(['A', 'B', 'C', 'D']);
  });
});
