import type { GameConfig } from '../schemas/config';

export type DifficultyPreset = 'easy' | 'normal' | 'hard';

interface Factors {
  /** Applied to the time allowed per question. */
  questionTime: number;
  /** Applied to the HP lost for a wrong answer or a timeout. */
  penalty: number;
  /** Applied to the opponent's HP. */
  enemyHp: number;
}

const FACTORS: Record<DifficultyPreset, Factors> = {
  easy: { questionTime: 4 / 3, penalty: 2 / 3, enemyHp: 0.8 },
  normal: { questionTime: 1, penalty: 1, enemyHp: 1 },
  hard: { questionTime: 2 / 3, penalty: 1.5, enemyHp: 1.25 },
};

/**
 * A preset is the shipped defaults with three things scaled: time per question,
 * the cost of a mistake, and the opponent's HP. Everything else is the default.
 * With the shipped values: easy 20 s / 20 HP / 800, normal 15 s / 30 HP / 1000,
 * hard 10 s / 45 HP / 1250.
 */
export function applyDifficulty(defaults: GameConfig, preset: DifficultyPreset): GameConfig {
  const factors = FACTORS[preset];
  return {
    ...defaults,
    difficulty: preset,
    battle: {
      ...defaults.battle,
      questionTimeout: Math.max(1, Math.round(defaults.battle.questionTimeout * factors.questionTime)),
      enemyHP: Math.max(1, Math.round(defaults.battle.enemyHP * factors.enemyHp)),
    },
    damage: {
      ...defaults.damage,
      wrongAnswerPenalty: Math.round(defaults.damage.wrongAnswerPenalty * factors.penalty),
      timeoutPenalty: Math.round(defaults.damage.timeoutPenalty * factors.penalty),
    },
  };
}
