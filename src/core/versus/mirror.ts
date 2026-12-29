import { opponentOf, type SideId } from '../battle/side';
import type { BattleStateName } from '../battle/stateMachine';
import type { AnswerResolution, BattleResult, BattleSnapshot, HitInfo, SideSnapshot } from '../battle/types';
import type { PlayableQuestion } from '../schemas/question';

/**
 * In a two-player battle the host runs the rules with itself on the left. The
 * guest is shown the same battle mirrored, so that on every screen "left" is
 * the person looking at it. Nothing here changes a number; it only swaps sides.
 */

const MIRRORED_STATE: Partial<Record<BattleStateName, BattleStateName>> = { victory: 'defeat', defeat: 'victory' };

export function mirrorState(state: BattleStateName): BattleStateName {
  return MIRRORED_STATE[state] ?? state;
}

function mirrorSides(sides: Record<SideId, SideSnapshot>): Record<SideId, SideSnapshot> {
  return { left: { ...sides.right, side: 'left' }, right: { ...sides.left, side: 'right' } };
}

export function mirrorHit(hit: HitInfo): HitInfo {
  return { ...hit, attacker: opponentOf(hit.attacker), target: opponentOf(hit.target) };
}

function mirrorResolution(resolution: AnswerResolution): AnswerResolution {
  return { ...resolution, side: opponentOf(resolution.side), hit: mirrorHit(resolution.hit) };
}

export function mirrorResult(result: BattleResult): BattleResult {
  return {
    ...result,
    winner: result.winner === null ? null : opponentOf(result.winner),
    sides: mirrorSides(result.sides),
    history: result.history.map(mirrorResolution),
  };
}

export function mirrorSnapshot(snapshot: BattleSnapshot): BattleSnapshot {
  const { left, right } = snapshot.roundResolutions;
  return {
    ...snapshot,
    state: mirrorState(snapshot.state),
    sides: mirrorSides(snapshot.sides),
    roundResolutions: {
      ...(right ? { left: mirrorResolution(right) } : {}),
      ...(left ? { right: mirrorResolution(left) } : {}),
    },
    result: snapshot.result ? mirrorResult(snapshot.result) : null,
  };
}

/**
 * What the left side of this snapshot may see. Until that side has answered
 * the current question, the snapshot carries neither the correct answer nor
 * the other side's answer, so the answer cannot be read from what is sent.
 */
export function withoutSecrets(snapshot: BattleSnapshot): BattleSnapshot {
  const answering = snapshot.question !== null && !snapshot.roundResolutions.left && snapshot.result === null;
  if (!answering || !snapshot.question) return snapshot;

  const hidden = new Set(['correctAnswer', 'explanation']);
  const visible = Object.fromEntries(Object.entries(snapshot.question.question).filter(([field]) => !hidden.has(field)));
  return {
    ...snapshot,
    // The screen never reads the answer of a question that has no resolution yet.
    question: { ...snapshot.question, question: visible as unknown as PlayableQuestion },
    roundResolutions: {},
  };
}
