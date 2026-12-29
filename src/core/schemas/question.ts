import { z } from 'zod';
import { LocalizedTextSchema } from './localized';

export const ANSWER_IDS = ['A', 'B', 'C', 'D'] as const;
export const AnswerIdSchema = z.enum(ANSWER_IDS);
export type AnswerId = z.infer<typeof AnswerIdSchema>;

export const QUESTION_CATEGORIES = ['grammar', 'vocabulary', 'kanji', 'reading', 'listening', 'other'] as const;

export const AnswerSchema = z.object({
  id: AnswerIdSchema,
  text: z.string().trim().min(1, 'Missing answer text'),
});

export const QuestionSchema = z
  .object({
    id: z.string().regex(/^[A-Za-z0-9_-]+$/, 'Invalid question ID'),
    level: z.string().min(1),
    category: z.enum(QUESTION_CATEGORIES),
    question: z.string().trim().min(1, 'Missing question text'),
    furigana: z.string().default(''),
    translation: LocalizedTextSchema.optional(),
    answers: z.array(AnswerSchema).length(4, 'A question needs exactly four choices'),
    correctAnswer: AnswerIdSchema.optional(),
    explanation: LocalizedTextSchema.optional(),
    difficulty: z.number().int().min(1).max(5).default(1),
    timeLimit: z.number().positive().optional(),
    audio: z.string().optional(),
    image: z.string().optional(),
    tags: z.array(z.string()).default([]),
    status: z.enum(['ready', 'needs_review']).default('ready'),
    reviewNotes: z.array(z.string()).default([]),
  })
  .superRefine((question, ctx) => {
    const ids = question.answers.map((answer) => answer.id);
    if (new Set(ids).size !== ids.length) {
      ctx.addIssue({ code: 'custom', path: ['answers'], message: 'Duplicate answer ID' });
    }
    // A question may be stored without an answer key, but only while flagged for review.
    if (question.status === 'ready' && question.correctAnswer === undefined) {
      ctx.addIssue({ code: 'custom', path: ['correctAnswer'], message: 'Missing correct answer' });
    }
  });

export type Question = z.infer<typeof QuestionSchema>;

export const QuestionSetSchema = z
  .object({
    schemaVersion: z.literal(1),
    id: z.string().regex(/^[A-Za-z0-9_-]+$/, 'Invalid question set ID'),
    name: LocalizedTextSchema,
    description: LocalizedTextSchema.optional(),
    level: z.string().min(1),
    tags: z.array(z.string()).default([]),
    source: z.string().default('bundled'),
    createdAt: z.string().optional(),
    updatedAt: z.string().optional(),
    questions: z.array(QuestionSchema),
  })
  .superRefine((set, ctx) => {
    const seen = new Set<string>();
    set.questions.forEach((question, index) => {
      if (seen.has(question.id)) {
        ctx.addIssue({
          code: 'custom',
          path: ['questions', index, 'id'],
          message: `Duplicate question ID "${question.id}"`,
        });
      }
      seen.add(question.id);
    });
  });

export type QuestionSet = z.infer<typeof QuestionSetSchema>;

/** A question that may be served in a battle: reviewed and with an answer key. */
export type PlayableQuestion = Question & { correctAnswer: AnswerId };

export function isPlayable(question: Question): question is PlayableQuestion {
  return question.status === 'ready' && question.correctAnswer !== undefined;
}
