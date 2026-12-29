import type { SideStats } from '../battle/types';

export interface PerformanceSummary {
  /** Questions this side faced: correct + incorrect + timeouts. */
  questions: number;
  correct: number;
  incorrect: number;
  timeouts: number;
  /** Correct answers as a fraction of questions faced (0–1). 0 when none were faced. */
  accuracy: number;
  /** Mean time of the questions answered in time, in ms. null when none were answered. */
  averageResponseMs: number | null;
  maxCombo: number;
  criticals: number;
  damageDealt: number;
  damageTaken: number;
}

/** Figures for the results screen, derived from one side's battle statistics. */
export function summarize(stats: SideStats): PerformanceSummary {
  const questions = stats.correct + stats.incorrect + stats.timeouts;
  const answered = stats.responseTimesMs.length;
  return {
    questions,
    correct: stats.correct,
    incorrect: stats.incorrect,
    timeouts: stats.timeouts,
    accuracy: questions === 0 ? 0 : stats.correct / questions,
    averageResponseMs: answered === 0 ? null : stats.responseTimesMs.reduce((sum, ms) => sum + ms, 0) / answered,
    maxCombo: stats.maxCombo,
    criticals: stats.criticals,
    damageDealt: stats.damageDealt,
    damageTaken: stats.damageTaken,
  };
}
