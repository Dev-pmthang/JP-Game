import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import type { GameContent } from '../../src/application/ports/ContentRepository';
import { createSoloBattle } from '../../src/application/use-cases/createSoloBattle';
import type { BattleManager } from '../../src/core/battle/BattleManager';
import { BATTLE_STATES, isTerminal } from '../../src/core/battle/stateMachine';
import type { AnswerResolution, BattleEvent } from '../../src/core/battle/types';
import { GameConfigSchema } from '../../src/core/schemas/config';
import type { AnswerId } from '../../src/core/schemas/question';
import { summarize } from '../../src/core/stats/summary';
import { createRng } from '../../src/core/util/rng';
import { StaticContentRepository } from '../../src/infrastructure/repositories/StaticContentRepository';

const publicDir = resolve(import.meta.dirname, '../../public');
let content: GameContent;

beforeAll(async () => {
  content = await new StaticContentRepository('./', async (url) => ({
    ok: true,
    status: 200,
    json: async () => JSON.parse(readFileSync(resolve(publicDir, url.replace(/^\.\//, '')), 'utf8')) as unknown,
  })).loadContent();
});

function battleWith(seed: number, config = content.config): BattleManager {
  const [momo, yuki] = content.characters;
  if (!momo || !yuki) throw new Error('Expected two bundled characters');
  return createSoloBattle({ player: momo, opponent: yuki, questionPacks: content.questionPacks, config, seed });
}

type Strategy = (battle: BattleManager) => AnswerId | null;
const alwaysCorrect: Strategy = (battle) => battle.getSnapshot().question?.question.correctAnswer ?? null;
const alwaysWrong: Strategy = (battle) => {
  const question = battle.getSnapshot().question;
  return question?.choices.find((choice) => choice.id !== question.question.correctAnswer)?.id ?? null;
};
const neverAnswers: Strategy = () => null;

/** Plays a whole battle in 100 ms steps, answering each question after `thinkMs`. */
function play(battle: BattleManager, strategy: Strategy, thinkMs: number): BattleEvent[] {
  const events: BattleEvent[] = [];
  battle.on((event) => events.push(event));
  battle.start();
  for (let step = 0; step < 200_000 && !isTerminal(battle.getSnapshot().state); step++) {
    battle.update(100);
    const snapshot = battle.getSnapshot();
    if (snapshot.state !== 'questionActive') continue;
    // Thinking time is read from the question clock itself, not counted separately.
    if (snapshot.questionLimitMs - snapshot.questionRemainingMs >= thinkMs) {
      const answer = strategy(battle);
      if (answer) battle.submitAnswer('left', answer);
    }
  }
  return events;
}

describe('a Solo battle with the bundled content and default configuration', () => {
  it('starts from a valid question pack with HP scaled by each character', () => {
    const snapshot = battleWith(1).getSnapshot();
    expect(snapshot.sides.left).toMatchObject({ characterId: 'momo', hp: 1000, controller: 'human', answers: true });
    expect(snapshot.sides.right).toMatchObject({ characterId: 'yuki', hp: 1100, controller: 'ai', answers: false });
  });

  it('is won by knockout when every answer is correct', () => {
    const battle = battleWith(11);
    const events = play(battle, alwaysCorrect, 2000);
    const { state, result, sides } = battle.getSnapshot();

    expect(state).toBe('victory');
    expect(result).toMatchObject({ winner: 'left', reason: 'ko' });
    expect(sides.right.hp).toBe(0);
    expect(sides.left.hp).toBe(1000);

    const stats = summarize(sides.left.stats);
    expect(stats).toMatchObject({ incorrect: 0, timeouts: 0, accuracy: 1, averageResponseMs: 2000, damageDealt: 1100 });
    expect(stats.correct).toBe(result?.rounds);
    expect(stats.maxCombo).toBe(result?.rounds);
    expect(events.filter((event) => event.type === 'battleEnded')).toHaveLength(1);
  });

  it('is lost by knockout when every answer is wrong', () => {
    const battle = battleWith(12, GameConfigSchema.parse({ battle: { duration: 0 } }));
    play(battle, alwaysWrong, 1000);
    const { state, result, sides } = battle.getSnapshot();

    expect(state).toBe('defeat');
    expect(result).toMatchObject({ winner: 'right', reason: 'ko', rounds: 34 }); // ceil(1000 / 30)
    expect(sides).toMatchObject({ left: { hp: 0 }, right: { hp: 1100 } });
    expect(summarize(sides.left.stats)).toMatchObject({ correct: 0, incorrect: 34, accuracy: 0, maxCombo: 0, damageTaken: 1000 });
  });

  it('is lost on time when the player never answers', () => {
    const battle = battleWith(13);
    const events = play(battle, neverAnswers, 0);
    const { state, result, sides } = battle.getSnapshot();

    // 180 s of question time = 12 questions of 15 s, each a 30 HP timeout penalty.
    expect(state).toBe('defeat');
    expect(result).toMatchObject({ winner: 'right', reason: 'time', rounds: 12 });
    expect(sides.left.hp).toBe(1000 - 12 * 30);
    expect(sides.left.stats).toMatchObject({ timeouts: 12, correct: 0, incorrect: 0, responseTimesMs: [] });
    expect(events.filter((event) => event.type === 'answerResolved')).toHaveLength(12);
  });

  it('never repeats a question before the pack has been used up', () => {
    const battle = battleWith(14, GameConfigSchema.parse({ battle: { duration: 0, enemyHP: 100_000, maxQuestions: 24 } }));
    const events = play(battle, alwaysCorrect, 14_000);
    const asked = events.flatMap((event) => (event.type === 'questionPresented' ? [event.question.question.id] : []));
    expect(asked).toHaveLength(24);
    expect(new Set(asked).size).toBe(24);
    expect(battle.getSnapshot().result?.reason).toBe('questions');
  });

  it('replays identically from the same seed and differently from another', () => {
    const record = (seed: number) => {
      const battle = battleWith(seed);
      play(battle, alwaysCorrect, 3000);
      return JSON.stringify(battle.getSnapshot().result);
    };
    expect(record(21)).toBe(record(21));
    expect(record(21)).not.toBe(record(22));
  });
});

describe('battle invariants under random play', () => {
  it('holds for 300 seeded battles of arbitrary commands', { timeout: 60_000 }, () => {
    const answers: AnswerId[] = ['A', 'B', 'C', 'D'];
    let checks = 0;
    // A plain check instead of expect(): this loop runs over a million times.
    const check = (condition: boolean, message: string): void => {
      checks += 1;
      if (!condition) throw new Error(`Invariant broken: ${message}`);
    };

    for (let seed = 1; seed <= 300; seed++) {
      const rng = createRng(seed * 7919);
      const config = GameConfigSchema.parse({
        battle: { duration: seed % 3 === 0 ? 0 : 40, playerHP: 300, enemyHP: 400, maxQuestions: seed % 5 === 0 ? 6 : 0 },
      });
      const battle = battleWith(seed, config);
      const perRound = new Map<number, AnswerResolution[]>();
      let ended = 0;
      let lastQuestionRound = 0;

      battle.on((event) => {
        if (event.type === 'battleEnded') ended += 1;
        if (event.type === 'questionPresented') {
          check(event.round === lastQuestionRound + 1, `seed ${seed}: rounds must count up by one`);
          lastQuestionRound = event.round;
        }
        if (event.type === 'answerResolved') {
          const list = perRound.get(event.resolution.round) ?? [];
          list.push(event.resolution);
          perRound.set(event.resolution.round, list);
          const { damage, hpLost } = event.resolution.hit;
          check(Number.isInteger(damage) && damage >= 0, `seed ${seed}: damage must be a non-negative integer`);
          check(hpLost >= 0 && hpLost <= damage, `seed ${seed}: HP lost must not exceed damage`);
        }
      });

      for (let step = 0; step < 1500; step++) {
        const before = battle.getSnapshot();
        const roll = rng();
        // Every command may be sent at any time; none may throw or corrupt the battle.
        if (roll < 0.45) battle.update(rng() * 4000);
        else if (roll < 0.6) battle.submitAnswer(rng() < 0.9 ? 'left' : 'right', answers[Math.floor(rng() * 4)] as AnswerId);
        else if (roll < 0.68) battle.pause();
        else if (roll < 0.8) battle.resume();
        else if (roll < 0.88) battle.completeAnimation();
        else if (roll < 0.96) battle.skipFeedback();
        else if (roll < 0.99) battle.start();
        else if (roll > 0.9995) battle.cancel();

        const after = battle.getSnapshot();
        const at = `seed ${seed}, step ${step}, ${before.state} → ${after.state}`;
        check(BATTLE_STATES.includes(after.state), `${at}: unknown state`);
        for (const side of [after.sides.left, after.sides.right]) {
          check(Number.isInteger(side.hp) && side.hp >= 0 && side.hp <= side.maxHp, `${at}: HP out of range (${side.hp})`);
        }
        check(after.sides.left.hp <= before.sides.left.hp, `${at}: left HP rose`);
        check(after.sides.right.hp <= before.sides.right.hp, `${at}: right HP rose`);
        check(after.questionRemainingMs >= 0, `${at}: negative question clock`);
        check(after.battleRemainingMs === null || after.battleRemainingMs >= 0, `${at}: negative battle clock`);
        if (isTerminal(before.state) || (before.state === 'paused' && after.state === 'paused')) {
          check(JSON.stringify(after) === JSON.stringify(before), `${at}: a frozen battle changed`);
        }
      }

      // At most one resolution per question in Solo, and the result is announced exactly once.
      for (const [round, list] of perRound) check(list.length === 1, `seed ${seed}: round ${round} resolved ${list.length} times`);
      const final = battle.getSnapshot();
      check(ended === (isTerminal(final.state) ? 1 : 0), `seed ${seed}: battleEnded fired ${ended} times`);
      if (final.result && final.result.reason !== 'cancelled') {
        const knockedOut = final.sides.left.hp === 0 || final.sides.right.hp === 0;
        check((final.result.reason === 'ko') === knockedOut, `seed ${seed}: reason ${final.result.reason} with knockout=${knockedOut}`);
        check(final.result.history.length === perRound.size, `seed ${seed}: history length`);
      }
    }
    expect(checks).toBeGreaterThan(1_000_000);
  });
});
