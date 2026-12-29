import type { AnswerOutcome, BattleResult } from '../battle/types';
import type { BattleRecord, QuestionProgress } from '../schemas/progress';
import { summarize } from '../stats/summary';

/** One answered question, as it is fed into the player's progress. */
export interface AnswerEntry {
  questionId: string;
  outcome: AnswerOutcome;
}

/** A missed question leaves the review list after this many correct answers in a row. */
export const MASTERY_STREAK = 2;

/** The progress for a question after one more answer. `at` is an ISO 8601 time. */
export function applyAnswer(previous: QuestionProgress | undefined, entry: AnswerEntry, at: string): QuestionProgress {
  const base = previous ?? { questionId: entry.questionId, correct: 0, incorrect: 0, timeouts: 0, streak: 0 };
  return {
    questionId: entry.questionId,
    correct: base.correct + (entry.outcome === 'correct' ? 1 : 0),
    incorrect: base.incorrect + (entry.outcome === 'incorrect' ? 1 : 0),
    timeouts: base.timeouts + (entry.outcome === 'timeout' ? 1 : 0),
    streak: entry.outcome === 'correct' ? base.streak + 1 : 0,
    lastOutcome: entry.outcome,
    lastAnsweredAt: at,
  };
}

/** Whether a question belongs on the review list: missed at least once and not yet mastered again. */
export function needsReview(progress: QuestionProgress): boolean {
  return progress.incorrect + progress.timeouts > 0 && progress.streak < MASTERY_STREAK;
}

/** The player's answers in a finished battle, in the order they were given. */
export function answersOf(result: BattleResult): AnswerEntry[] {
  return result.history
    .filter((resolution) => resolution.side === 'left')
    .map((resolution) => ({ questionId: resolution.question.id, outcome: resolution.outcome }));
}

/**
 * What is kept of a finished battle. Returns null for a cancelled battle:
 * an abandoned battle is not part of the player's record.
 */
export function toBattleRecord(result: BattleResult, playerId: string, opponentId: string, finishedAt: string): BattleRecord | null {
  if (result.reason === 'cancelled') return null;
  const { left, right } = result.sides;
  const summary = summarize(left.stats);
  return {
    finishedAt,
    playerId,
    opponentId,
    outcome: result.winner === 'left' ? 'victory' : result.winner === 'right' ? 'defeat' : 'draw',
    reason: result.reason,
    rounds: result.rounds,
    playerHp: left.hp,
    playerMaxHp: left.maxHp,
    opponentHp: right.hp,
    opponentMaxHp: right.maxHp,
    questions: summary.questions,
    correct: summary.correct,
    incorrect: summary.incorrect,
    timeouts: summary.timeouts,
    averageResponseMs: summary.averageResponseMs,
    maxCombo: summary.maxCombo,
    criticals: summary.criticals,
    damageDealt: summary.damageDealt,
    damageTaken: summary.damageTaken,
  };
}

export interface OverallStats {
  battles: number;
  victories: number;
  defeats: number;
  draws: number;
  questions: number;
  correct: number;
  /** Correct answers as a fraction of questions faced in battles (0–1). 0 when none. */
  accuracy: number;
  bestCombo: number;
}

export function overallStats(records: readonly BattleRecord[]): OverallStats {
  const questions = records.reduce((sum, record) => sum + record.questions, 0);
  const correct = records.reduce((sum, record) => sum + record.correct, 0);
  return {
    battles: records.length,
    victories: records.filter((record) => record.outcome === 'victory').length,
    defeats: records.filter((record) => record.outcome === 'defeat').length,
    draws: records.filter((record) => record.outcome === 'draw').length,
    questions,
    correct,
    accuracy: questions === 0 ? 0 : correct / questions,
    bestCombo: records.reduce((best, record) => Math.max(best, record.maxCombo), 0),
  };
}
