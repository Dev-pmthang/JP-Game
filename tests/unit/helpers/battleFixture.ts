import type { z } from 'zod';
import { BattleManager } from '../../../src/core/battle/BattleManager';
import type { BattleEvent, CombatantSetup } from '../../../src/core/battle/types';
import { QuizManager } from '../../../src/core/quiz/QuizManager';
import type { Skill } from '../../../src/core/schemas/character';
import { GameConfigSchema, type GameConfig } from '../../../src/core/schemas/config';
import { QuestionSchema, type AnswerId, type Question } from '../../../src/core/schemas/question';
import { createRng, type Rng } from '../../../src/core/util/rng';

export type ConfigInput = z.input<typeof GameConfigSchema>;

/** The shipped defaults, with any overrides. Validated like a real configuration file. */
export function makeConfig(overrides: ConfigInput = {}): GameConfig {
  return GameConfigSchema.parse(overrides);
}

/** `count` valid questions, Q1…Qn. The correct answer is always A unless stated. */
export function makeQuestions(count: number, overrides: Partial<Record<string, unknown>> = {}): Question[] {
  return Array.from({ length: count }, (_, index) =>
    QuestionSchema.parse({
      id: `Q${index + 1}`,
      level: 'N5',
      category: 'grammar',
      question: `問題${index + 1}`,
      answers: [
        { id: 'A', text: 'に' },
        { id: 'B', text: 'を' },
        { id: 'C', text: 'で' },
        { id: 'D', text: 'が' },
      ],
      correctAnswer: 'A',
      ...overrides,
    }),
  );
}

/** Returns the given values in order, then `fallback` forever. */
export function scriptedRng(values: number[], fallback = 0.999): Rng {
  let index = 0;
  return () => values[index++] ?? fallback;
}

export const SLASH: Skill = {
  id: 'slash',
  name: 'Slash',
  element: 'slash',
  effect: '',
  damageMultiplier: 1,
  trigger: 'normal',
};

export const CORRECT: AnswerId = 'A';
export const WRONG: AnswerId = 'B';

export interface BattleFixtureOptions {
  config?: ConfigInput;
  /** Values handed to the critical-hit roll, in order. Default: never critical. */
  criticalRolls?: number[];
  questions?: Question[];
  left?: Partial<CombatantSetup>;
  right?: Partial<CombatantSetup>;
  /** Both sides answer (PvP-style) instead of Solo. */
  bothAnswer?: boolean;
}

export interface BattleFixture {
  battle: BattleManager;
  config: GameConfig;
  events: BattleEvent[];
  /** Starts the battle and runs the intro, leaving the first question active. */
  toFirstQuestion(): void;
  /** Ends the attack animation and the feedback pause, leaving the next question active (or the battle over). */
  toNextQuestion(): void;
  /** Lets `ms` pass on the question clock, then submits the left side's answer. */
  answerAfter(ms: number, answer: AnswerId): void;
}

/** A battle with predictable inputs: fixed question order, unshuffled answers, scripted critical rolls. */
export function makeBattle(options: BattleFixtureOptions = {}): BattleFixture {
  const config = makeConfig({
    ...options.config,
    battle: { shuffleAnswers: false, ...options.config?.battle },
    // The older tests were written for random criticals only; tests of the specials switch them on.
    damage: { criticalChance: 0.1, specialEvery: 0, ultimateEvery: 0, ...options.config?.damage },
  });
  const quiz = new QuizManager(options.questions ?? makeQuestions(8), {
    rng: createRng(1),
    shuffleAnswers: config.battle.shuffleAnswers,
    defaultTimeLimitSec: config.battle.questionTimeout,
  });
  const combatant = (hp: number, overrides: Partial<CombatantSetup> | undefined, answers: boolean): CombatantSetup => ({
    characterId: 'fighter',
    maxHp: hp,
    attackMultiplier: 1,
    skills: [SLASH],
    controller: 'human',
    answers,
    ...overrides,
  });

  const battle = new BattleManager({
    config,
    quiz,
    rng: scriptedRng(options.criticalRolls ?? []),
    combatants: {
      left: combatant(config.battle.playerHP, options.left, true),
      right: combatant(config.battle.enemyHP, options.right, options.bothAnswer ?? false),
    },
  });
  const events: BattleEvent[] = [];
  battle.on((event) => events.push(event));

  return {
    battle,
    config,
    events,
    toFirstQuestion() {
      battle.start();
      battle.update(config.battle.introDuration * 1000 + 1);
    },
    toNextQuestion() {
      battle.completeAnimation();
      battle.skipFeedback();
    },
    answerAfter(ms, answer) {
      if (ms > 0) battle.update(ms);
      battle.submitAnswer('left', answer);
    },
  };
}
