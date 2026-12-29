import type { PreparedQuestion } from '../quiz/QuizManager';
import type { Skill } from '../schemas/character';
import type { AnswerId, PlayableQuestion } from '../schemas/question';
import type { SideId } from './side';
import type { BattleStateName, PausableState } from './stateMachine';

/**
 * Who drives a side. The rules do not care: every controller acts through the
 * same commands, so network play means forwarding commands, not changing rules.
 */
export type ControllerKind = 'human' | 'ai' | 'remote';

export interface CombatantSetup {
  characterId: string;
  maxHp: number;
  attackMultiplier: number;
  skills: readonly Skill[];
  controller: ControllerKind;
  /**
   * Whether this side answers questions. In Solo the opponent does not: it only
   * punishes the player's mistakes. With two answering sides, both receive the
   * same question and each answer is resolved as it arrives.
   */
  answers: boolean;
}

export type AnswerOutcome = 'correct' | 'incorrect' | 'timeout';

/** Why a battle ended. `ko` beats `time`, which beats `questions`, when several apply at once. */
export type EndReason = 'ko' | 'time' | 'questions' | 'cancelled';

export interface SideStats {
  correct: number;
  incorrect: number;
  timeouts: number;
  /** HP actually removed from the opponent by this side's attacks. */
  damageDealt: number;
  /** HP this side actually lost, from attacks and penalties. */
  damageTaken: number;
  criticals: number;
  maxCombo: number;
  /** Response time of every question this side answered in time, in ms. */
  responseTimesMs: number[];
}

export interface SideSnapshot {
  side: SideId;
  characterId: string;
  hp: number;
  maxHp: number;
  combo: number;
  /** Every Nth correct answer in a row is this fighter's ultimate move; 0 when it has none or they are off. */
  ultimateEvery: number;
  controller: ControllerKind;
  answers: boolean;
  stats: SideStats;
}

/** One blow landing: an attack earned by a correct answer, or the penalty for a mistake. */
export interface HitInfo {
  kind: 'attack' | 'penalty';
  attacker: SideId;
  target: SideId;
  /** Damage as calculated. */
  damage: number;
  /** HP actually removed (less than `damage` when the target had less HP left). */
  hpLost: number;
  critical: boolean;
  /** The attacker's combo after this hit; 0 for penalties. */
  combo: number;
  skill: Skill | null;
  targetHpBefore: number;
  targetHp: number;
  ko: boolean;
}

export interface AnswerResolution {
  round: number;
  side: SideId;
  outcome: AnswerOutcome;
  question: PlayableQuestion;
  /** null on a timeout. */
  chosenAnswerId: AnswerId | null;
  correctAnswerId: AnswerId;
  responseMs: number;
  hit: HitInfo;
}

export interface BattleResult {
  /** null = draw or cancelled. */
  winner: SideId | null;
  reason: EndReason;
  /** Questions presented. */
  rounds: number;
  sides: Record<SideId, SideSnapshot>;
  history: AnswerResolution[];
}

export interface BattleSnapshot {
  state: BattleStateName;
  /** The state to return to on resume, while paused. */
  pausedFrom: PausableState | null;
  round: number;
  sides: Record<SideId, SideSnapshot>;
  /** null when the battle has no overall time limit. Only runs while a question is active. */
  battleRemainingMs: number | null;
  questionRemainingMs: number;
  questionLimitMs: number;
  /** Every Nth correct answer in a row is a special move; 0 when specials are off. */
  specialEvery: number;
  /** Time left in a timed state (preparing, attackAnimation, feedback). */
  stateRemainingMs: number;
  question: PreparedQuestion | null;
  /** Each side's resolution for the current question, once it has one. */
  roundResolutions: Partial<Record<SideId, AnswerResolution>>;
  result: BattleResult | null;
}

export type BattleEvent =
  | { type: 'stateChanged'; from: BattleStateName; to: BattleStateName }
  | { type: 'battleStarted'; snapshot: BattleSnapshot }
  | { type: 'questionPresented'; round: number; question: PreparedQuestion }
  | { type: 'answerResolved'; resolution: AnswerResolution }
  | { type: 'battleEnded'; result: BattleResult };

export type CommandRejection =
  /** The command makes no sense in the current state (e.g. an answer during the animation). */
  | 'invalid_state'
  /** The battle has already finished or been cancelled. */
  | 'battle_over'
  /** This side has already answered the current question. */
  | 'already_answered'
  /** This side does not answer questions in this battle. */
  | 'side_does_not_answer'
  /** The answer id is not one of the current question's choices. */
  | 'unknown_answer';

export type CommandResult<T = void> = { ok: true; value: T } | { ok: false; reason: CommandRejection };
