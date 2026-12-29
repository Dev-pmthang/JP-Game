import { z } from 'zod';

/**
 * Every field has a default, so a partial file (such as the short example in the
 * project brief) is valid. The shipped values live in public/data/config.default.json.
 */
export const BattleSectionSchema = z.object({
  /** Seconds of question time for the whole battle. 0 = no battle timer. */
  duration: z.number().min(0).default(180),
  playerHP: z.number().positive().default(1000),
  enemyHP: z.number().positive().default(1000),
  /** 0 = unlimited. */
  maxQuestions: z.number().int().min(0).default(0),
  /** Seconds per question, unless the question sets its own timeLimit. */
  questionTimeout: z.number().positive().default(15),
  /**
   * Longest time, in seconds, the battle waits for the attack animation. The
   * renderer may end the wait sooner by reporting that the animation finished.
   */
  attackAnimationDuration: z.number().min(0).default(0.9),
  /**
   * The same wait for a staged move: a skill, an ultimate or a finisher, which
   * take longer to show than an ordinary blow.
   */
  stagedMoveDuration: z.number().min(0).default(4.5),
  /** Seconds between a resolved question and the next one. */
  delayBetweenQuestions: z.number().min(0).default(1.5),
  /** Seconds the explanation stays on screen after a wrong answer (immediate feedback only). */
  feedbackDuration: z.number().min(0).default(6),
  /** Seconds before the first question. */
  introDuration: z.number().min(0).default(1.5),
  shuffleAnswers: z.boolean().default(true),
});

export const DamageSectionSchema = z
  .object({
    baseDamage: z.number().min(0).default(50),
    minDamage: z.number().min(0).default(20),
    maxDamage: z.number().positive().default(150),
    speedBonus: z.number().min(0).default(100),
    wrongAnswerPenalty: z.number().min(0).default(30),
    timeoutPenalty: z.number().min(0).default(30),
    /** Chance of a critical hit on any correct answer, on top of the guaranteed specials. */
    criticalChance: z.number().min(0).max(1).default(0),
    /**
     * Every Nth correct answer in a row is a guaranteed critical hit: the
     * fighter's special move. 0 switches the specials off.
     */
    specialEvery: z.number().int().min(0).default(3),
    /**
     * Every Nth correct answer in a row is the fighter's ultimate move, for a
     * fighter that has one. It takes the place of the special move when both
     * fall on the same answer. 0 switches ultimates off.
     */
    ultimateEvery: z.number().int().min(0).default(5),
    criticalMultiplier: z.number().min(1).default(1.5),
    /** Added to the multiplier for each consecutive correct answer after the first. */
    comboStep: z.number().min(0).default(0.1),
    comboMaxMultiplier: z.number().min(1).default(2),
  })
  .refine((damage) => damage.minDamage <= damage.maxDamage, {
    path: ['minDamage'],
    message: 'minDamage must not exceed maxDamage',
  });

export const LearningSectionSchema = z.object({
  feedback: z.enum(['immediate', 'afterBattle', 'none']).default('immediate'),
});

export const GameSectionSchema = z.object({
  soundEffects: z.boolean().default(true),
  music: z.boolean().default(true),
  /** Loudness from 0 to 1. The switches above turn each off without losing its loudness. */
  effectsVolume: z.number().min(0).max(1).default(0.8),
  musicVolume: z.number().min(0).max(1).default(0.5),
  animationQuality: z.enum(['low', 'medium', 'high']).default('high'),
  effectsIntensity: z.number().min(0).max(1).default(1),
  battleSpeed: z.number().min(0.5).max(2).default(1),
});

export const GameConfigSchema = z.object({
  schemaVersion: z.literal(1).default(1),
  difficulty: z.enum(['easy', 'normal', 'hard', 'custom']).default('normal'),
  battle: BattleSectionSchema.prefault({}),
  damage: DamageSectionSchema.prefault({}),
  learning: LearningSectionSchema.prefault({}),
  game: GameSectionSchema.prefault({}),
});

/**
 * For files a person hands us: the same rules, but unknown names are an error.
 * Without this, any JSON object at all (a question pack, say) would be accepted
 * as a configuration made entirely of defaults.
 */
export const ImportedGameConfigSchema = z.strictObject({
  schemaVersion: z.literal(1).default(1),
  difficulty: GameConfigSchema.shape.difficulty,
  battle: BattleSectionSchema.strict().prefault({}),
  damage: DamageSectionSchema.strict().prefault({}),
  learning: LearningSectionSchema.strict().prefault({}),
  game: GameSectionSchema.strict().prefault({}),
});

export type GameConfig = z.infer<typeof GameConfigSchema>;
export type DamageConfig = GameConfig['damage'];
