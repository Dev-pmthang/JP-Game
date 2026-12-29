import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MAX_CONFIG_FILE_LENGTH, parseConfigText, serializeConfig } from '../../src/application/services/configFile';
import { makeConfig } from './helpers/battleFixture';

const problemsOf = (text: string): string[] => {
  const result = parseConfigText(text);
  if (result.ok) throw new Error('Expected the file to be rejected');
  return result.problems;
};

describe('configuration file: accepted', () => {
  it('the shipped default file', () => {
    const text = readFileSync(resolve(import.meta.dirname, '../../public/data/config.default.json'), 'utf8');
    expect(parseConfigText(text)).toEqual({ ok: true, data: makeConfig() });
  });

  it('what the game itself exports, unchanged', () => {
    const config = makeConfig({ difficulty: 'custom', battle: { playerHP: 750, shuffleAnswers: false }, damage: { criticalChance: 0.25 } });
    expect(parseConfigText(serializeConfig(config))).toEqual({ ok: true, data: config });
  });

  it('a partial file, with defaults for the rest', () => {
    const result = parseConfigText('{ "battle": { "duration": 60 } }');
    expect(result.ok && result.data.battle.duration).toBe(60);
    expect(result.ok && result.data.battle.playerHP).toBe(1000);
    expect(result.ok && result.data.damage.baseDamage).toBe(50);
  });

  it('the short example from the project brief', () => {
    const result = parseConfigText(
      JSON.stringify({ battle: { duration: 180, playerHP: 1000, enemyHP: 1000, questionTimeout: 15 }, damage: { baseDamage: 50, maxDamage: 150, speedBonus: 100, wrongAnswerPenalty: 30 } }),
    );
    expect(result.ok).toBe(true);
  });
});

describe('configuration file: rejected with a reason', () => {
  it('text that is not JSON', () => {
    expect(problemsOf('{ "battle": ')[0]).toMatch(/^Not valid JSON: /);
    expect(problemsOf('')[0]).toMatch(/^Not valid JSON: /);
  });

  it('JSON that is not an object', () => {
    for (const text of ['[]', '42', '"text"', 'null', 'true']) {
      expect(problemsOf(text)).toEqual(['A configuration file must contain a JSON object.']);
    }
  });

  it('another kind of file, such as a question pack', () => {
    const text = readFileSync(resolve(import.meta.dirname, '../../public/question-packs/n5-starter.json'), 'utf8');
    const problems = problemsOf(text);
    expect(problems.join('\n')).toMatch(/questions/);
  });

  it('a misspelled setting, naming it', () => {
    expect(problemsOf('{ "battle": { "playerHp": 500 } }').join('\n')).toMatch(/battle.*playerHp/);
  });

  it('values of the wrong type, naming each path', () => {
    const problems = problemsOf('{ "battle": { "playerHP": "a lot", "shuffleAnswers": "yes" } }');
    expect(problems.some((problem) => problem.startsWith('battle.playerHP: '))).toBe(true);
    expect(problems.some((problem) => problem.startsWith('battle.shuffleAnswers: '))).toBe(true);
  });

  it('values out of range', () => {
    expect(problemsOf('{ "battle": { "playerHP": 0 } }')[0]).toMatch(/^battle\.playerHP: /);
    expect(problemsOf('{ "battle": { "questionTimeout": -5 } }')[0]).toMatch(/^battle\.questionTimeout: /);
    expect(problemsOf('{ "damage": { "criticalChance": 1.5 } }')[0]).toMatch(/^damage\.criticalChance: /);
    expect(problemsOf('{ "game": { "battleSpeed": 10 } }')[0]).toMatch(/^game\.battleSpeed: /);
    expect(problemsOf('{ "learning": { "feedback": "sometimes" } }')[0]).toMatch(/^learning\.feedback: /);
  });

  it('a minimum damage above the maximum', () => {
    expect(problemsOf('{ "damage": { "minDamage": 200, "maxDamage": 100 } }')).toEqual(['damage.minDamage: minDamage must not exceed maxDamage']);
  });

  it('an unknown schema version', () => {
    expect(problemsOf('{ "schemaVersion": 2 }')[0]).toMatch(/^schemaVersion: /);
  });

  it('a file far too large to be a configuration', () => {
    expect(problemsOf(' '.repeat(MAX_CONFIG_FILE_LENGTH + 1))).toEqual(['The file is too large to be a configuration file.']);
  });
});
