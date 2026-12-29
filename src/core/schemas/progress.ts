import { z } from 'zod';

/**
 * Shapes of what the game stores on the player's device. Stored data is read
 * back through these schemas, so a record damaged or written by another
 * version is dropped instead of crashing a page.
 */
export const AnswerOutcomeSchema = z.enum(['correct', 'incorrect', 'timeout']);

const count = z.number().int().min(0);

export const QuestionProgressSchema = z.object({
  questionId: z.string().min(1),
  correct: count,
  incorrect: count,
  timeouts: count,
  /** Correct answers in a row, up to now. */
  streak: count,
  lastOutcome: AnswerOutcomeSchema,
  /** ISO 8601 time. */
  lastAnsweredAt: z.string().min(1),
});
export type QuestionProgress = z.infer<typeof QuestionProgressSchema>;

export const BattleRecordSchema = z.object({
  /** Assigned by storage. */
  id: z.number().int().optional(),
  /** ISO 8601 time. */
  finishedAt: z.string().min(1),
  playerId: z.string().min(1),
  opponentId: z.string().min(1),
  outcome: z.enum(['victory', 'defeat', 'draw']),
  reason: z.enum(['ko', 'time', 'questions']),
  rounds: count,
  playerHp: z.number().min(0),
  playerMaxHp: z.number().positive(),
  opponentHp: z.number().min(0),
  opponentMaxHp: z.number().positive(),
  questions: count,
  correct: count,
  incorrect: count,
  timeouts: count,
  averageResponseMs: z.number().min(0).nullable(),
  maxCombo: count,
  criticals: count,
  damageDealt: z.number().min(0),
  damageTaken: z.number().min(0),
});
export type BattleRecord = z.infer<typeof BattleRecordSchema>;
