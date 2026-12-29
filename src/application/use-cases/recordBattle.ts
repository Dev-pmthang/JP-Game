import type { BattleResult } from '../../core/battle/types';
import { answersOf, toBattleRecord } from '../../core/progress/progress';
import type { ProgressRepository } from '../ports/Storage';

/**
 * Adds a finished battle to the player's history and its answers to their
 * per-question progress. An abandoned battle leaves no trace.
 * `finishedAt` is an ISO 8601 time.
 */
export async function recordBattle(
  progress: ProgressRepository,
  result: BattleResult,
  playerId: string,
  opponentId: string,
  finishedAt: string,
): Promise<void> {
  const record = toBattleRecord(result, playerId, opponentId, finishedAt);
  if (!record) return;
  await progress.saveBattle(record);
  await progress.recordAnswers(answersOf(result), finishedAt);
}
