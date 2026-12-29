import { BattleManager } from '../../core/battle/BattleManager';
import { QuizManager } from '../../core/quiz/QuizManager';
import type { Character } from '../../core/schemas/character';
import type { GameConfig } from '../../core/schemas/config';
import type { PlayableQuestion } from '../../core/schemas/question';
import { createRng } from '../../core/util/rng';

export interface VersusBattleRequest {
  /** The player whose machine runs the battle; on the left. */
  host: Character;
  /** The player who joined; on the right. */
  guest: Character;
  /** The host's questions. Both players are asked the same ones. */
  questions: readonly PlayableQuestion[];
  /** The host's settings apply to both players. */
  config: GameConfig;
  seed: number;
}

/**
 * Sets up a battle between two people. Both sides answer every question: a
 * correct answer strikes the other player, a wrong answer or a timeout costs
 * the penalty. Both start from the same base HP, so neither seat is favoured.
 */
export function createVersusBattle({ host, guest, questions, config, seed }: VersusBattleRequest): BattleManager {
  const quiz = new QuizManager(questions, {
    rng: createRng(seed),
    shuffleAnswers: config.battle.shuffleAnswers,
    defaultTimeLimitSec: config.battle.questionTimeout,
  });
  const seat = (character: Character, controller: 'human' | 'remote') => ({
    characterId: character.id,
    maxHp: config.battle.playerHP * character.stats.hpMultiplier,
    attackMultiplier: character.stats.attackMultiplier,
    skills: character.skills,
    controller,
    answers: true,
  });

  return new BattleManager({
    config,
    quiz,
    rng: createRng(seed ^ 0x9e3779b9),
    combatants: { left: seat(host, 'human'), right: seat(guest, 'remote') },
  });
}
