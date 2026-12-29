import { BattleManager } from '../../core/battle/BattleManager';
import { questionPoolFor } from '../../core/character/questionPool';
import { QuizManager } from '../../core/quiz/QuizManager';
import type { Character } from '../../core/schemas/character';
import type { GameConfig } from '../../core/schemas/config';
import type { QuestionSet } from '../../core/schemas/question';
import { createRng } from '../../core/util/rng';

export interface SoloBattleRequest {
  player: Character;
  opponent: Character;
  questionPacks: readonly QuestionSet[];
  /** Packs that every character may use, in addition to the ones assigned to them. */
  extraPackIds?: readonly string[];
  config: GameConfig;
  /** The same seed gives the same question order, answer order and critical hits. */
  seed: number;
}

/**
 * Sets up a Solo battle: the player (left) answers questions drawn from their
 * own character's packs; the opponent (right) only strikes back on mistakes.
 */
export function createSoloBattle({ player, opponent, questionPacks, extraPackIds, config, seed }: SoloBattleRequest): BattleManager {
  const quiz = new QuizManager(questionPoolFor(player, questionPacks, extraPackIds), {
    // Separate streams, so the number of questions asked never shifts the critical-hit rolls.
    rng: createRng(seed),
    shuffleAnswers: config.battle.shuffleAnswers,
    defaultTimeLimitSec: config.battle.questionTimeout,
  });

  return new BattleManager({
    config,
    quiz,
    rng: createRng(seed ^ 0x9e3779b9),
    combatants: {
      left: {
        characterId: player.id,
        maxHp: config.battle.playerHP * player.stats.hpMultiplier,
        attackMultiplier: player.stats.attackMultiplier,
        skills: player.skills,
        controller: 'human',
        answers: true,
      },
      right: {
        characterId: opponent.id,
        maxHp: config.battle.enemyHP * opponent.stats.hpMultiplier,
        attackMultiplier: opponent.stats.attackMultiplier,
        skills: opponent.skills,
        controller: 'ai',
        answers: false,
      },
    },
  });
}
