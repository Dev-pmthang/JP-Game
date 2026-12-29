import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import Dexie from 'dexie';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AppStorage } from '../../src/application/ports/Storage';
import { BattleRecordSchema, type BattleRecord } from '../../src/core/schemas/progress';
import { QuestionSetSchema } from '../../src/core/schemas/question';
import { createIndexedDbStorage, DATABASE_NAME, openStorage } from '../../src/infrastructure/storage/indexedDbStorage';
import { createMemoryStorage } from '../../src/infrastructure/storage/memoryStorage';
import { makeConfig } from '../unit/helpers/battleFixture';

const AT = '2026-12-29T10:00:00.000Z';

const battle = (overrides: Partial<BattleRecord> = {}): BattleRecord =>
  BattleRecordSchema.parse({
    finishedAt: AT, playerId: 'momo', opponentId: 'yuki', outcome: 'victory', reason: 'ko', rounds: 7,
    playerHp: 970, playerMaxHp: 1000, opponentHp: 0, opponentMaxHp: 1100, questions: 7, correct: 6, incorrect: 1,
    timeouts: 0, averageResponseMs: 2100.5, maxCombo: 6, criticals: 1, damageDealt: 1100, damageTaken: 30,
    ...overrides,
  });

const pack = QuestionSetSchema.parse(
  JSON.parse(readFileSync(resolve(import.meta.dirname, '../../public/question-packs/n5-starter.json'), 'utf8')),
);

/** Each test gets its own empty browser database. Opening it again stands in for a page reload. */
function browser() {
  const options = { indexedDB: new IDBFactory(), IDBKeyRange };
  const opened: { close(): void }[] = [];
  return {
    options,
    open() {
      const storage = createIndexedDbStorage(options);
      opened.push(storage);
      return storage;
    },
    closeAll: () => opened.forEach((storage) => storage.close()),
  };
}

let current: ReturnType<typeof browser> | undefined;
afterEach(() => {
  current?.closeAll();
  current = undefined;
  vi.restoreAllMocks();
});

const implementations: [string, () => { first: AppStorage; reopen: (() => AppStorage) | null }][] = [
  [
    'IndexedDB',
    () => {
      current = browser();
      const session = current;
      return { first: session.open(), reopen: () => session.open() };
    },
  ],
  ['memory fallback', () => ({ first: createMemoryStorage(), reopen: null })],
];

describe.each(implementations)('%s storage', (_name, create) => {
  it('has no settings, battles, progress or packs to begin with', async () => {
    const { first } = create();
    expect(await first.settings.load()).toBeNull();
    expect(await first.progress.listBattles()).toEqual([]);
    expect(await first.progress.listQuestionProgress()).toEqual([]);
    expect(await first.questionPacks.list()).toEqual([]);
  });

  it('saves, replaces and clears the settings', async () => {
    const { first } = create();
    const config = makeConfig({ difficulty: 'custom', battle: { playerHP: 750 } });
    await first.settings.save(config);
    expect(await first.settings.load()).toEqual(config);

    await first.settings.save(makeConfig({ battle: { playerHP: 500 } }));
    expect((await first.settings.load())?.battle.playerHP).toBe(500);

    await first.settings.clear();
    expect(await first.settings.load()).toBeNull();
  });

  it('lists battles newest first, each with its own id', async () => {
    const { first } = create();
    await first.progress.saveBattle(battle({ finishedAt: '2026-12-29T10:00:00.000Z', outcome: 'victory' }));
    await first.progress.saveBattle(battle({ finishedAt: '2026-12-29T11:00:00.000Z', outcome: 'defeat' }));
    await first.progress.saveBattle(battle({ finishedAt: '2026-12-29T12:00:00.000Z', outcome: 'draw' }));

    const battles = await first.progress.listBattles();
    expect(battles.map((record) => record.outcome)).toEqual(['draw', 'defeat', 'victory']);
    expect(new Set(battles.map((record) => record.id)).size).toBe(3);
    expect(battles[2]).toMatchObject({ averageResponseMs: 2100.5, damageDealt: 1100 });
  });

  it('accumulates answers per question, across calls', async () => {
    const { first } = create();
    await first.progress.recordAnswers(
      [
        { questionId: 'N5_G01', outcome: 'incorrect' },
        { questionId: 'N5_G02', outcome: 'correct' },
        { questionId: 'N5_G01', outcome: 'correct' },
      ],
      AT,
    );
    await first.progress.recordAnswers([{ questionId: 'N5_G01', outcome: 'timeout' }], '2026-12-30T00:00:00.000Z');

    const progress = new Map((await first.progress.listQuestionProgress()).map((item) => [item.questionId, item]));
    expect(progress.get('N5_G01')).toEqual({
      questionId: 'N5_G01', correct: 1, incorrect: 1, timeouts: 1, streak: 0, lastOutcome: 'timeout', lastAnsweredAt: '2026-12-30T00:00:00.000Z',
    });
    expect(progress.get('N5_G02')).toMatchObject({ correct: 1, streak: 1 });
  });

  it('clearing progress removes battles and question progress but keeps settings and packs', async () => {
    const { first } = create();
    await first.settings.save(makeConfig());
    await first.questionPacks.save(pack);
    await first.progress.saveBattle(battle());
    await first.progress.recordAnswers([{ questionId: 'N5_G01', outcome: 'incorrect' }], AT);

    await first.progress.clear();
    expect(await first.progress.listBattles()).toEqual([]);
    expect(await first.progress.listQuestionProgress()).toEqual([]);
    expect(await first.settings.load()).not.toBeNull();
    expect(await first.questionPacks.list()).toHaveLength(1);
  });

  it('saves a question pack, replaces it by id, and removes it', async () => {
    const { first } = create();
    await first.questionPacks.save(pack);
    await first.questionPacks.save({ ...pack, level: 'N4' });
    const stored = await first.questionPacks.list();
    expect(stored).toHaveLength(1);
    expect(stored[0]?.level).toBe('N4');
    expect(stored[0]?.questions).toHaveLength(24);
    expect(stored[0]?.questions[0]).toEqual(pack.questions[0]);

    await first.questionPacks.remove(pack.id);
    await first.questionPacks.remove('never-existed');
    expect(await first.questionPacks.list()).toEqual([]);
  });

  it('is not affected by later changes to an object it was given', async () => {
    const { first } = create();
    const config = makeConfig();
    await first.settings.save(config);
    config.battle.playerHP = 1;
    expect((await first.settings.load())?.battle.playerHP).toBe(1000);
  });
});

describe('IndexedDB storage across a reload', () => {
  it('keeps settings, battles, progress and packs', async () => {
    current = browser();
    const before = current.open();
    const config = makeConfig({ difficulty: 'hard', battle: { questionTimeout: 10 } });
    await before.settings.save(config);
    await before.progress.saveBattle(battle());
    await before.progress.recordAnswers([{ questionId: 'N5_K03', outcome: 'incorrect' }], AT);
    await before.questionPacks.save(pack);
    before.close();

    const after = current.open();
    expect(after.persistent).toBe(true);
    expect(await after.settings.load()).toEqual(config);
    expect(await after.progress.listBattles()).toHaveLength(1);
    expect((await after.progress.listQuestionProgress())[0]).toMatchObject({ questionId: 'N5_K03', incorrect: 1 });
    expect((await after.questionPacks.list())[0]?.id).toBe(pack.id);
  });

  it('continues the progress of a question from an earlier visit', async () => {
    current = browser();
    await current.open().progress.recordAnswers([{ questionId: 'Q', outcome: 'incorrect' }], AT);
    const after = current.open();
    await after.progress.recordAnswers([{ questionId: 'Q', outcome: 'correct' }], AT);
    expect((await after.progress.listQuestionProgress())[0]).toMatchObject({ correct: 1, incorrect: 1, streak: 1 });
  });
});

describe('damaged stored data', () => {
  /** Writes rows straight into the database, bypassing the repository, as another version or a bug might. */
  async function writeRaw(options: { indexedDB: IDBFactory; IDBKeyRange: typeof IDBKeyRange }, table: string, rows: unknown[]) {
    const raw = new Dexie(DATABASE_NAME, options);
    await raw.open();
    await raw.table(table).bulkPut(rows);
    raw.close();
  }

  it('ignores saved settings that are no longer valid', async () => {
    current = browser();
    const storage = current.open();
    await storage.settings.save(makeConfig());
    await writeRaw(current.options, 'settings', [{ key: 'config', value: { battle: { playerHP: -5 } } }]);
    expect(await storage.settings.load()).toBeNull();
  });

  it('skips damaged battle and progress rows and keeps the good ones', async () => {
    current = browser();
    const storage = current.open();
    await storage.progress.saveBattle(battle());
    await storage.progress.recordAnswers([{ questionId: 'GOOD', outcome: 'correct' }], AT);
    await writeRaw(current.options, 'battles', [{ id: 99, outcome: 'won easily' }]);
    await writeRaw(current.options, 'questionProgress', [{ questionId: 'BAD', correct: 'many' }]);

    expect(await storage.progress.listBattles()).toHaveLength(1);
    expect((await storage.progress.listQuestionProgress()).map((item) => item.questionId)).toEqual(['GOOD']);
  });

  it('starts a damaged question over instead of failing to record an answer', async () => {
    current = browser();
    const storage = current.open();
    await storage.settings.load();
    await writeRaw(current.options, 'questionProgress', [{ questionId: 'BAD', correct: 'many' }]);
    await storage.progress.recordAnswers([{ questionId: 'BAD', outcome: 'incorrect' }], AT);
    expect(await storage.progress.listQuestionProgress()).toEqual([
      { questionId: 'BAD', correct: 0, incorrect: 1, timeouts: 0, streak: 0, lastOutcome: 'incorrect', lastAnsweredAt: AT },
    ]);
  });

  it('skips a stored question pack that no longer passes validation', async () => {
    current = browser();
    const storage = current.open();
    await storage.questionPacks.save(pack);
    await writeRaw(current.options, 'questionPacks', [{ id: 'broken', questions: 'none' }]);
    expect((await storage.questionPacks.list()).map((item) => item.id)).toEqual([pack.id]);
  });
});

describe('opening storage', () => {
  it('uses IndexedDB when the browser allows it', async () => {
    current = browser();
    const storage = await openStorage(current.options);
    expect(storage.persistent).toBe(true);
    (storage as AppStorage & { close(): void }).close();
  });

  it('falls back to memory, with a warning, when the browser refuses', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const refusing = {
      open: () => {
        throw new DOMException('The user denied permission to access the database.', 'SecurityError');
      },
    } as unknown as IDBFactory;

    const storage = await openStorage({ indexedDB: refusing, IDBKeyRange });
    expect(storage.persistent).toBe(false);
    expect(warn).toHaveBeenCalledTimes(1);

    // The fallback is fully usable.
    await storage.settings.save(makeConfig({ battle: { playerHP: 400 } }));
    expect((await storage.settings.load())?.battle.playerHP).toBe(400);
  });
});
