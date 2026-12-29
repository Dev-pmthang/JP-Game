import { describe, expect, it } from 'vitest';
import { CharacterListSchema, CharacterSchema } from '../../src/core/schemas/character';
import { GameConfigSchema } from '../../src/core/schemas/config';
import { localize } from '../../src/core/schemas/localized';
import { ContentManifestSchema } from '../../src/core/schemas/manifest';
import { validate } from '../../src/core/schemas/validate';
import { hasFuriganaMarkup, parseFurigana, stripFurigana } from '../../src/core/util/furigana';
import { clamp, createRng, shuffle } from '../../src/core/util/rng';
import { dictionaries, isLanguage, LANGUAGES } from '../../src/localization';

describe('furigana', () => {
  it('splits annotated kanji from plain text', () => {
    expect(parseFurigana('私[わたし]は毎日[まいにち]学校[がっこう]に行[い]きます。')).toEqual([
      { text: '私', reading: 'わたし' },
      { text: 'は' },
      { text: '毎日', reading: 'まいにち' },
      { text: '学校', reading: 'がっこう' },
      { text: 'に' },
      { text: '行', reading: 'い' },
      { text: 'きます。' },
    ]);
  });

  it('leaves text without annotations untouched', () => {
    expect(parseFurigana('ひらがな と カタカナ')).toEqual([{ text: 'ひらがな と カタカナ' }]);
    expect(hasFuriganaMarkup('「水」は どう')).toBe(false);
  });

  it('handles digits before kanji and the iteration mark', () => {
    expect(stripFurigana('毎晩[まいばん]11時[じ]に')).toBe('毎晩11時に');
    expect(parseFurigana('時々[ときどき]')).toEqual([{ text: '時々', reading: 'ときどき' }]);
  });

  it('gives the same answer when called repeatedly', () => {
    const text = '水[みず]';
    expect(hasFuriganaMarkup(text)).toBe(true);
    expect(hasFuriganaMarkup(text)).toBe(true);
  });

  it('parses the first annotation even right after a check (regression)', () => {
    const text = '私[わたし]は学校[がっこう]';
    expect(hasFuriganaMarkup(text)).toBe(true);
    expect(parseFurigana(text).map((segment) => segment.reading)).toEqual(['わたし', undefined, 'がっこう']);
    expect(hasFuriganaMarkup(text)).toBe(true);
    expect(stripFurigana(text)).toBe('私は学校');
    expect(parseFurigana(text)[0]).toEqual({ text: '私', reading: 'わたし' });
  });
});

describe('seedable random source', () => {
  it('repeats the same sequence for the same seed', () => {
    const a = createRng(42);
    const b = createRng(42);
    expect(Array.from({ length: 5 }, a)).toEqual(Array.from({ length: 5 }, b));
  });

  it('stays within [0, 1) and differs between seeds', () => {
    const rng = createRng(7);
    const values = Array.from({ length: 1000 }, rng);
    expect(Math.min(...values)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...values)).toBeLessThan(1);
    expect(createRng(1)()).not.toBe(createRng(2)());
  });

  it('shuffles into a permutation without changing the input', () => {
    const input = [1, 2, 3, 4, 5, 6];
    const output = shuffle(input, createRng(3));
    expect(input).toEqual([1, 2, 3, 4, 5, 6]);
    expect([...output].sort()).toEqual(input);
  });

  it('clamps to both bounds', () => {
    expect(clamp(5, 0, 3)).toBe(3);
    expect(clamp(-5, 0, 3)).toBe(0);
    expect(clamp(2, 0, 3)).toBe(2);
  });
});

describe('localized text', () => {
  it('prefers the requested language, then English, then any value', () => {
    expect(localize({ vi: 'Xin chào', en: 'Hello' }, 'vi')).toBe('Xin chào');
    expect(localize({ en: 'Hello' }, 'vi')).toBe('Hello');
    expect(localize({ ja: 'こんにちは' }, 'vi')).toBe('こんにちは');
    expect(localize('Plain', 'vi')).toBe('Plain');
    expect(localize(undefined, 'vi')).toBe('');
  });
});

describe('interface dictionaries', () => {
  const collect = (value: unknown, path: string, out: Map<string, unknown>): void => {
    if (value && typeof value === 'object') {
      for (const [key, child] of Object.entries(value)) collect(child, path ? `${path}.${key}` : key, out);
    } else {
      out.set(path, value);
    }
  };

  it('has Vietnamese and English with exactly the same keys and no empty text', () => {
    const [vi, en] = LANGUAGES.map((language) => {
      const entries = new Map<string, unknown>();
      collect(dictionaries[language], '', entries);
      return entries;
    }) as [Map<string, unknown>, Map<string, unknown>];

    expect([...en.keys()].sort()).toEqual([...vi.keys()].sort());
    for (const entries of [vi, en]) {
      for (const [key, value] of entries) {
        if (typeof value === 'string') expect(value.trim(), key).not.toBe('');
        else expect(typeof value, key).toBe('function');
      }
    }
  });

  it('recognises supported language codes only', () => {
    expect(isLanguage('vi')).toBe(true);
    expect(isLanguage('en')).toBe(true);
    expect(isLanguage('ja')).toBe(false);
    expect(isLanguage(null)).toBe(false);
  });
});

describe('configuration schema', () => {
  it('fills every default from an empty object', () => {
    const config = GameConfigSchema.parse({});
    expect(config.battle.questionTimeout).toBe(15);
    expect(config.damage).toMatchObject({ baseDamage: 50, minDamage: 20, maxDamage: 150, speedBonus: 100 });
    expect(config.difficulty).toBe('normal');
  });

  it('accepts the short example from the project brief', () => {
    const result = validate(GameConfigSchema, {
      battle: { duration: 180, playerHP: 1000, enemyHP: 1000, questionTimeout: 15 },
      damage: { baseDamage: 50, maxDamage: 150, minDamage: 20, speedBonus: 100, wrongAnswerPenalty: 30, criticalMultiplier: 1.5 },
      difficulty: 'normal',
    });
    expect(result.ok).toBe(true);
  });

  it('rejects impossible values with the field name', () => {
    const result = validate(GameConfigSchema, {
      battle: { playerHP: 0 },
      damage: { minDamage: 200, maxDamage: 100, criticalChance: 1.5 },
    });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    const report = result.problems.join('\n');
    expect(report).toContain('battle.playerHP');
    expect(report).toContain('damage.criticalChance');
    expect(report).toContain('minDamage must not exceed maxDamage');
  });
});

describe('character schema', () => {
  const character = (overrides: Record<string, unknown> = {}) => ({
    schemaVersion: 1,
    id: 'hero',
    name: 'Hero',
    level: 'N5',
    questionSetIds: ['pack'],
    skills: [{ id: 'hit', name: 'Hit', element: 'slash' }],
    visual: { palette: { primary: '#ff0000', secondary: '#00ff00', glow: '#0000ff' } },
    ...overrides,
  });

  it('fills in stats, roles and the procedural style', () => {
    const parsed = CharacterSchema.parse(character());
    expect(parsed.stats).toEqual({ hpMultiplier: 1, attackMultiplier: 1 });
    expect(parsed.roles).toEqual(['player', 'enemy']);
    expect(parsed.visual).toMatchObject({ type: 'procedural', style: { hair: 'spiky', weapon: 'katana' } });
    expect(parsed.skills[0]).toMatchObject({ damageMultiplier: 1, trigger: 'normal' });
  });

  it('rejects a bad colour, no skills, no question pack and duplicate IDs', () => {
    expect(validate(CharacterSchema, character({ visual: { palette: { primary: 'red', secondary: '#00ff00', glow: '#0000ff' } } })).ok).toBe(false);
    expect(validate(CharacterSchema, character({ skills: [] })).ok).toBe(false);
    expect(validate(CharacterSchema, character({ questionSetIds: [] })).ok).toBe(false);
    expect(validate(CharacterListSchema, [character(), character()]).ok).toBe(false);
  });
});

describe('content manifest schema', () => {
  it('rejects absolute, parent-relative and remote paths', () => {
    const manifest = (path: string) => ({
      schemaVersion: 1,
      contentVersion: '1',
      config: 'data/config.json',
      characters: path,
      questionPacks: ['a.json'],
    });
    expect(validate(ContentManifestSchema, manifest('data/characters.json')).ok).toBe(true);
    expect(validate(ContentManifestSchema, manifest('/etc/passwd')).ok).toBe(false);
    expect(validate(ContentManifestSchema, manifest('../secret.json')).ok).toBe(false);
    expect(validate(ContentManifestSchema, manifest('https://example.com/x.json')).ok).toBe(false);
  });
});
