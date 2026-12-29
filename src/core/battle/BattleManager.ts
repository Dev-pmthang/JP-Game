import { tierOf } from '../character/moveTier';
import { nextCombo } from '../combo/combo';
import { calculateDamage, rollCritical } from '../damage/DamageCalculator';
import { evaluateAnswer, type PreparedQuestion, type QuizManager } from '../quiz/QuizManager';
import type { Skill } from '../schemas/character';
import type { GameConfig } from '../schemas/config';
import type { AnswerId } from '../schemas/question';
import { Emitter, type Listener } from '../util/emitter';
import type { Rng } from '../util/rng';
import { opponentOf, SIDES, type SideId } from './side';
import {
  assertTransition,
  isPausable,
  isTerminal,
  type BattleStateName,
  type PausableState,
} from './stateMachine';
import type {
  AnswerOutcome,
  AnswerResolution,
  BattleEvent,
  BattleResult,
  BattleSnapshot,
  CombatantSetup,
  CommandRejection,
  CommandResult,
  EndReason,
  HitInfo,
  SideSnapshot,
  SideStats,
} from './types';

export interface BattleSetup {
  combatants: Record<SideId, CombatantSetup>;
  config: GameConfig;
  quiz: QuizManager;
  /** Used for critical-hit rolls only: exactly one roll per correct answer. */
  rng: Rng;
}

interface SideRuntime extends CombatantSetup {
  side: SideId;
  hp: number;
  combo: number;
  stats: SideStats;
}

const OK: CommandResult = { ok: true, value: undefined };

function reject(reason: CommandRejection): { ok: false; reason: CommandRejection } {
  return { ok: false, reason };
}

/** True on every `every`-th answer of a streak; never when `every` is 0. */
function isMilestone(combo: number, every: number): boolean {
  return every > 0 && combo > 0 && combo % every === 0;
}

/** The skill used for a hit: a matching special one if the character has it, otherwise the normal one. */
export function pickSkill(skills: readonly Skill[], critical: boolean, combo: number, ultimate = false): Skill | null {
  const byTrigger = (trigger: Skill['trigger']) => skills.find((skill) => skill.trigger === trigger);
  return (
    (ultimate ? byTrigger('ultimate') : undefined) ??
    (critical ? byTrigger('critical') : undefined) ??
    (combo >= 3 ? byTrigger('combo') : undefined) ??
    byTrigger('normal') ??
    skills[0] ??
    null
  );
}

/**
 * Runs one battle. It owns HP, combos, timers and the state machine, and it is
 * the only thing that changes them. It knows nothing about rendering: callers
 * send commands, advance time with `update`, and listen for events.
 *
 * Timing:
 * - The battle clock and the question clock only run while a question is active.
 * - `update` advances the current state by the given time. Time left over after
 *   a state ends is dropped, so each call makes at most one move.
 * - A question that runs out resolves as a timeout exactly once.
 */
export class BattleManager {
  private state: BattleStateName = 'idle';
  private pausedFrom: PausableState | null = null;
  private round = 0;
  private readonly sides: Record<SideId, SideRuntime>;
  private battleRemainingMs: number | null;
  private questionRemainingMs = 0;
  private questionLimitMs = 0;
  private stateRemainingMs = 0;
  private question: PreparedQuestion | null = null;
  private roundResolutions: Partial<Record<SideId, AnswerResolution>> = {};
  private readonly history: AnswerResolution[] = [];
  private knockout = false;
  private result: BattleResult | null = null;
  private readonly emitter = new Emitter<BattleEvent>();
  private readonly config: GameConfig;
  private readonly quiz: QuizManager;
  private readonly rng: Rng;

  constructor(setup: BattleSetup) {
    this.config = setup.config;
    this.quiz = setup.quiz;
    this.rng = setup.rng;

    const answering = SIDES.filter((side) => setup.combatants[side].answers);
    if (answering.length === 0) throw new Error('A battle needs at least one side that answers questions.');

    const runtime = (side: SideId): SideRuntime => {
      const combatant = setup.combatants[side];
      if (!(combatant.maxHp > 0)) throw new Error(`Side "${side}" needs a positive maximum HP.`);
      return {
        ...combatant,
        side,
        maxHp: Math.round(combatant.maxHp),
        hp: Math.round(combatant.maxHp),
        combo: 0,
        stats: {
          correct: 0,
          incorrect: 0,
          timeouts: 0,
          damageDealt: 0,
          damageTaken: 0,
          criticals: 0,
          maxCombo: 0,
          responseTimesMs: [],
        },
      };
    };
    this.sides = { left: runtime('left'), right: runtime('right') };
    this.battleRemainingMs = this.config.battle.duration > 0 ? this.config.battle.duration * 1000 : null;
  }

  // ── Observation ────────────────────────────────────────────────────────

  /** Subscribes to battle events. Returns the function that unsubscribes. */
  on(listener: Listener<BattleEvent>): () => void {
    return this.emitter.on(listener);
  }

  /** A copy of the current state. Changing it does not affect the battle. */
  getSnapshot(): BattleSnapshot {
    return {
      state: this.state,
      pausedFrom: this.pausedFrom,
      round: this.round,
      sides: this.snapshotSides(),
      battleRemainingMs: this.battleRemainingMs,
      questionRemainingMs: this.questionRemainingMs,
      questionLimitMs: this.questionLimitMs,
      specialEvery: this.config.damage.specialEvery,
      stateRemainingMs: this.stateRemainingMs,
      question: this.question,
      roundResolutions: { ...this.roundResolutions },
      result: this.result,
    };
  }

  // ── Commands ───────────────────────────────────────────────────────────

  start(): CommandResult {
    if (this.state !== 'idle') return reject(isTerminal(this.state) ? 'battle_over' : 'invalid_state');
    this.transition('preparing');
    this.stateRemainingMs = this.scaled(this.config.battle.introDuration);
    this.emitter.emit({ type: 'battleStarted', snapshot: this.getSnapshot() });
    return OK;
  }

  /**
   * Submits one side's answer to the current question. Accepted once per side
   * per question, and only while the question is active.
   */
  submitAnswer(side: SideId, answerId: AnswerId): CommandResult<AnswerResolution> {
    if (isTerminal(this.state)) return reject('battle_over');
    if (this.state !== 'questionActive' || !this.question) return reject('invalid_state');
    if (!this.sides[side].answers) return reject('side_does_not_answer');
    if (this.roundResolutions[side]) return reject('already_answered');
    if (!this.question.choices.some((choice) => choice.id === answerId)) return reject('unknown_answer');

    const outcome: AnswerOutcome = evaluateAnswer(this.question.question, answerId) ? 'correct' : 'incorrect';
    const resolution = this.resolve(side, answerId, outcome);
    if (this.knockout || this.everyoneAnswered()) this.finishQuestion();
    return { ok: true, value: resolution };
  }

  /** Advances the battle clock. Non-positive or non-finite values are ignored. */
  update(elapsedMs: number): void {
    if (!Number.isFinite(elapsedMs) || elapsedMs <= 0) return;

    switch (this.state) {
      case 'preparing':
        if (this.countDown(elapsedMs)) this.presentQuestion();
        break;
      case 'questionActive':
        this.tickQuestion(elapsedMs);
        break;
      case 'attackAnimation':
        if (this.countDown(elapsedMs)) this.afterAnimation();
        break;
      case 'feedback':
        if (this.countDown(elapsedMs)) this.advance();
        break;
      default:
        break; // idle, paused and finished battles do not move with time
    }
  }

  /** Ends the attack animation early, when the renderer reports it has finished. */
  completeAnimation(): CommandResult {
    if (this.state !== 'attackAnimation') return this.rejectForState();
    this.afterAnimation();
    return OK;
  }

  /** Ends the feedback pause early, when the player chooses to continue. */
  skipFeedback(): CommandResult {
    if (this.state !== 'feedback') return this.rejectForState();
    this.advance();
    return OK;
  }

  /** Freezes every timer until `resume`. */
  pause(): CommandResult {
    if (!isPausable(this.state)) return this.rejectForState();
    this.pausedFrom = this.state;
    this.transition('paused');
    return OK;
  }

  resume(): CommandResult {
    if (this.state !== 'paused' || !this.pausedFrom) return this.rejectForState();
    const target = this.pausedFrom;
    this.pausedFrom = null;
    this.transition(target);
    return OK;
  }

  /** Abandons the battle. There is no winner. */
  cancel(): CommandResult {
    if (isTerminal(this.state)) return reject('battle_over');
    this.pausedFrom = null;
    this.finish('cancelled', null, 'cancelled');
    return OK;
  }

  // ── Internals ──────────────────────────────────────────────────────────

  private rejectForState(): { ok: false; reason: CommandRejection } {
    return reject(isTerminal(this.state) ? 'battle_over' : 'invalid_state');
  }

  private transition(to: BattleStateName): void {
    const from = this.state;
    assertTransition(from, to);
    this.state = to;
    this.emitter.emit({ type: 'stateChanged', from, to });
  }

  /** Seconds from configuration → milliseconds at the configured battle speed. */
  private scaled(seconds: number): number {
    return (seconds * 1000) / this.config.game.battleSpeed;
  }

  /** Counts the current timed state down. True when it has run out. */
  private countDown(elapsedMs: number): boolean {
    this.stateRemainingMs = Math.max(0, this.stateRemainingMs - elapsedMs);
    return this.stateRemainingMs === 0;
  }

  private presentQuestion(): void {
    this.round += 1;
    this.question = this.quiz.next();
    this.questionLimitMs = this.question.timeLimitMs;
    this.questionRemainingMs = this.question.timeLimitMs;
    this.roundResolutions = {};
    this.transition('questionActive');
    this.emitter.emit({ type: 'questionPresented', round: this.round, question: this.question });
  }

  private tickQuestion(elapsedMs: number): void {
    this.questionRemainingMs = Math.max(0, this.questionRemainingMs - elapsedMs);
    if (this.battleRemainingMs !== null) {
      this.battleRemainingMs = Math.max(0, this.battleRemainingMs - elapsedMs);
    }

    if (this.questionRemainingMs === 0) {
      // The question clock wins a tie with the battle clock: the timeout is
      // resolved first, and the time limit is applied before the next question.
      for (const side of SIDES) {
        if (this.knockout) break;
        if (this.sides[side].answers && !this.roundResolutions[side]) this.resolve(side, null, 'timeout');
      }
      this.finishQuestion();
    } else if (this.battleRemainingMs === 0) {
      this.endByComparison('time');
    }
  }

  private everyoneAnswered(): boolean {
    return SIDES.every((side) => !this.sides[side].answers || this.roundResolutions[side] !== undefined);
  }

  /** Applies one side's result to the battle. HP and combo change here and nowhere else. */
  private resolve(side: SideId, chosenAnswerId: AnswerId | null, outcome: AnswerOutcome): AnswerResolution {
    const question = this.question as PreparedQuestion;
    const me = this.sides[side];
    const opponent = this.sides[opponentOf(side)];
    const responseMs = outcome === 'timeout' ? this.questionLimitMs : this.questionLimitMs - this.questionRemainingMs;

    me.combo = nextCombo(me.combo, outcome === 'correct');
    let hit: HitInfo;

    if (outcome === 'correct') {
      me.stats.correct += 1;
      me.stats.maxCombo = Math.max(me.stats.maxCombo, me.combo);
      me.stats.responseTimesMs.push(responseMs);

      // Rolled on every correct answer, whether or not it decides anything, so the stream stays in step.
      const lucky = rollCritical(this.rng, this.config.damage);
      const { specialEvery } = this.config.damage;
      // An ultimate is a critical hit too; a fighter without one is not affected by the setting.
      const ultimate = isMilestone(me.combo, this.ultimateEveryFor(me.skills));
      const critical = ultimate || lucky || isMilestone(me.combo, specialEvery);
      if (critical) me.stats.criticals += 1;
      const skill = pickSkill(me.skills, critical, me.combo, ultimate);
      const { damage } = calculateDamage(
        {
          remainingMs: this.questionRemainingMs,
          limitMs: this.questionLimitMs,
          combo: me.combo,
          critical,
          skillMultiplier: skill?.damageMultiplier ?? 1,
          attackMultiplier: me.attackMultiplier,
        },
        this.config.damage,
      );
      hit = this.applyHit('attack', me, opponent, damage, critical, me.combo, skill);
    } else {
      if (outcome === 'timeout') {
        me.stats.timeouts += 1;
      } else {
        me.stats.incorrect += 1;
        me.stats.responseTimesMs.push(responseMs);
      }
      const penalty = outcome === 'timeout' ? this.config.damage.timeoutPenalty : this.config.damage.wrongAnswerPenalty;
      // The opponent strikes back; the blow is not an earned attack and builds no combo.
      hit = this.applyHit('penalty', opponent, me, Math.round(penalty), false, 0, pickSkill(opponent.skills, false, 0));
    }

    const resolution: AnswerResolution = {
      round: this.round,
      side,
      outcome,
      question: question.question,
      chosenAnswerId,
      correctAnswerId: question.question.correctAnswer,
      responseMs,
      hit,
    };
    this.roundResolutions[side] = resolution;
    this.history.push(resolution);
    this.emitter.emit({ type: 'answerResolved', resolution });
    return resolution;
  }

  private applyHit(
    kind: HitInfo['kind'],
    attacker: SideRuntime,
    target: SideRuntime,
    damage: number,
    critical: boolean,
    combo: number,
    skill: Skill | null,
  ): HitInfo {
    const targetHpBefore = target.hp;
    target.hp = Math.max(0, target.hp - damage);
    const hpLost = targetHpBefore - target.hp;
    target.stats.damageTaken += hpLost;
    if (kind === 'attack') attacker.stats.damageDealt += hpLost;
    const ko = target.hp === 0;
    if (ko) this.knockout = true;
    // The blow that knocks out is the attacker's finisher, when it has one. The damage is already decided.
    if (ko) skill = attacker.skills.find((candidate) => candidate.trigger === 'finisher') ?? skill;
    return {
      kind,
      attacker: attacker.side,
      target: target.side,
      damage,
      hpLost,
      critical,
      combo,
      skill,
      targetHpBefore,
      targetHp: target.hp,
      ko,
    };
  }

  /** The ultimate setting as it applies to a fighter: 0 for one that has no ultimate move. */
  private ultimateEveryFor(skills: readonly Skill[]): number {
    return skills.some((skill) => skill.trigger === 'ultimate') ? this.config.damage.ultimateEvery : 0;
  }

  private finishQuestion(): void {
    this.transition('answerResolving');
    this.transition('attackAnimation');
    // A staged move has its own length, which the speed of the battle does not shorten.
    const staged = Object.values(this.roundResolutions).some(({ hit }) => hit.skill !== null && tierOf(hit.skill) !== 'normal');
    this.stateRemainingMs = staged
      ? this.config.battle.stagedMoveDuration * 1000
      : this.scaled(this.config.battle.attackAnimationDuration);
  }

  private afterAnimation(): void {
    if (this.knockout) {
      const winner = SIDES.find((side) => this.sides[side].hp > 0) ?? null;
      this.finishWithWinner(winner, 'ko');
      return;
    }
    const mistake = Object.values(this.roundResolutions).some((resolution) => resolution.outcome !== 'correct');
    const linger = mistake && this.config.learning.feedback === 'immediate';
    this.transition('feedback');
    this.stateRemainingMs = this.scaled(
      linger ? this.config.battle.feedbackDuration : this.config.battle.delayBetweenQuestions,
    );
  }

  private advance(): void {
    this.transition('nextQuestion');
    const { maxQuestions } = this.config.battle;
    if (this.battleRemainingMs === 0) {
      this.endByComparison('time');
    } else if (maxQuestions > 0 && this.round >= maxQuestions) {
      this.endByComparison('questions');
    } else {
      this.presentQuestion();
    }
  }

  /** No knockout: the side with the larger share of its HP left wins; equal shares draw. */
  private endByComparison(reason: 'time' | 'questions'): void {
    const left = this.sides.left.hp / this.sides.left.maxHp;
    const right = this.sides.right.hp / this.sides.right.maxHp;
    this.finishWithWinner(left === right ? null : left > right ? 'left' : 'right', reason);
  }

  private finishWithWinner(winner: SideId | null, reason: EndReason): void {
    this.finish(winner === null ? 'draw' : winner === 'left' ? 'victory' : 'defeat', winner, reason);
  }

  private finish(state: 'victory' | 'defeat' | 'draw' | 'cancelled', winner: SideId | null, reason: EndReason): void {
    this.transition(state);
    this.stateRemainingMs = 0;
    this.result = { winner, reason, rounds: this.round, sides: this.snapshotSides(), history: [...this.history] };
    this.emitter.emit({ type: 'battleEnded', result: this.result });
  }

  private snapshotSides(): Record<SideId, SideSnapshot> {
    const copy = (side: SideRuntime): SideSnapshot => ({
      side: side.side,
      characterId: side.characterId,
      hp: side.hp,
      maxHp: side.maxHp,
      combo: side.combo,
      ultimateEvery: this.ultimateEveryFor(side.skills),
      controller: side.controller,
      answers: side.answers,
      stats: { ...side.stats, responseTimesMs: [...side.stats.responseTimesMs] },
    });
    return { left: copy(this.sides.left), right: copy(this.sides.right) };
  }
}
