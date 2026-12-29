import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ValidationError } from '../../src/core/schemas/validate';
import {
  ContentLoadError,
  StaticContentRepository,
  type FetchLike,
} from '../../src/infrastructure/repositories/StaticContentRepository';

const publicDir = resolve(import.meta.dirname, '../../public');

/** Serves the real bundled files, with optional per-path replacements. */
function fakeFetch(overrides: Record<string, unknown | Error | number> = {}): FetchLike {
  return async (url) => {
    const path = url.replace(/^\.\//, '');
    const override = overrides[path];
    if (override instanceof Error) throw override;
    if (typeof override === 'number') return { ok: false, status: override, json: async () => ({}) };
    if (override !== undefined) return { ok: true, status: 200, json: async () => override };
    const text = readFileSync(resolve(publicDir, path), 'utf8');
    return { ok: true, status: 200, json: async () => JSON.parse(text) as unknown };
  };
}

const bundledPack = JSON.parse(readFileSync(resolve(publicDir, 'question-packs/n5-starter.json'), 'utf8')) as {
  questions: Record<string, unknown>[];
};

describe('StaticContentRepository', () => {
  it('loads and validates the bundled content', async () => {
    const content = await new StaticContentRepository('./', fakeFetch()).loadContent();
    expect(content.characters).toHaveLength(22);
    expect(content.characters.slice(0, 2).map((character) => character.id)).toEqual(['momo', 'yuki']);
    expect(content.questionPacks).toHaveLength(1);
    expect(content.questionPacks[0]?.questions.length).toBeGreaterThanOrEqual(20);
    expect(content.questionPacks[0]?.questions[0]?.question).toBe('私は毎日学校___行きます。');
  });

  it('reports a missing file with its name and HTTP status', async () => {
    const repository = new StaticContentRepository('./', fakeFetch({ 'data/characters.json': 404 }));
    await expect(repository.loadContent()).rejects.toThrow(ContentLoadError);
    await expect(repository.loadContent()).rejects.toThrow('data/characters.json: HTTP 404');
  });

  it('reports a network failure', async () => {
    const repository = new StaticContentRepository('./', fakeFetch({ 'data/manifest.json': new Error('offline') }));
    await expect(repository.loadContent()).rejects.toThrow('data/manifest.json: offline');
  });

  it('rejects a pack containing a malformed question and says where', async () => {
    const broken = structuredClone(bundledPack);
    (broken.questions[2] as { answers: unknown[] }).answers.pop();
    const repository = new StaticContentRepository('./', fakeFetch({ 'question-packs/n5-starter.json': broken }));
    await expect(repository.loadContent()).rejects.toThrow(ValidationError);
    await expect(repository.loadContent()).rejects.toThrow('questions.2.answers');
  });

  it('rejects a pack whose question has no answer key rather than guessing one', async () => {
    const broken = structuredClone(bundledPack);
    delete broken.questions[0]?.correctAnswer;
    const repository = new StaticContentRepository('./', fakeFetch({ 'question-packs/n5-starter.json': broken }));
    await expect(repository.loadContent()).rejects.toThrow('Missing correct answer');
  });

  it('rejects a character that points at a pack that does not exist', async () => {
    const characters = JSON.parse(readFileSync(resolve(publicDir, 'data/characters.json'), 'utf8')) as {
      questionSetIds: string[];
    }[];
    (characters[0] as { questionSetIds: string[] }).questionSetIds = ['pack_missing'];
    const repository = new StaticContentRepository('./', fakeFetch({ 'data/characters.json': characters }));
    await expect(repository.loadContent()).rejects.toThrow('unknown question pack "pack_missing"');
  });
});
