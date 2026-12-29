/**
 * The battle state machine: every state a battle can be in and every move
 * between them that is allowed. Anything not listed here is rejected.
 *
 *   idle → preparing → questionActive → answerResolving → attackAnimation
 *        → feedback → nextQuestion → questionActive → …
 *
 * `answerResolving` and `nextQuestion` are decision points the battle passes
 * through without waiting. A battle that runs out of time ends in victory,
 * defeat or draw with the reason "time"; there is no separate timeout state.
 * Victory and defeat are from the left side's point of view (the player in Solo).
 */
export const BATTLE_STATES = [
  'idle',
  'preparing',
  'questionActive',
  'answerResolving',
  'attackAnimation',
  'feedback',
  'nextQuestion',
  'paused',
  'victory',
  'defeat',
  'draw',
  'cancelled',
] as const;

export type BattleStateName = (typeof BATTLE_STATES)[number];

export const TERMINAL_STATES = ['victory', 'defeat', 'draw', 'cancelled'] as const;
export type TerminalState = (typeof TERMINAL_STATES)[number];

/** States in which time is passing and the battle can be paused. */
export const PAUSABLE_STATES = ['preparing', 'questionActive', 'attackAnimation', 'feedback'] as const;
export type PausableState = (typeof PAUSABLE_STATES)[number];

const OUTCOMES = ['victory', 'defeat', 'draw'] as const;

const TRANSITIONS: Record<BattleStateName, readonly BattleStateName[]> = {
  idle: ['preparing', 'cancelled'],
  preparing: ['questionActive', 'paused', 'cancelled'],
  // A question ends with an answer or timeout, or the battle clock runs out mid-question.
  questionActive: ['answerResolving', ...OUTCOMES, 'paused', 'cancelled'],
  answerResolving: ['attackAnimation'],
  // After the blow lands the battle either continues or ends in a knockout.
  attackAnimation: ['feedback', ...OUTCOMES, 'paused', 'cancelled'],
  feedback: ['nextQuestion', 'paused', 'cancelled'],
  // Time limit and question limit are checked here, between questions.
  nextQuestion: ['questionActive', ...OUTCOMES],
  paused: [...PAUSABLE_STATES, 'cancelled'],
  victory: [],
  defeat: [],
  draw: [],
  cancelled: [],
};

export function isTerminal(state: BattleStateName): state is TerminalState {
  return (TERMINAL_STATES as readonly string[]).includes(state);
}

export function isPausable(state: BattleStateName): state is PausableState {
  return (PAUSABLE_STATES as readonly string[]).includes(state);
}

export function canTransition(from: BattleStateName, to: BattleStateName): boolean {
  return TRANSITIONS[from].includes(to);
}

export function allowedTransitions(from: BattleStateName): readonly BattleStateName[] {
  return TRANSITIONS[from];
}

export class InvalidTransitionError extends Error {
  constructor(
    readonly from: BattleStateName,
    readonly to: BattleStateName,
  ) {
    super(`Invalid battle state transition: ${from} → ${to}`);
    this.name = 'InvalidTransitionError';
  }
}

export function assertTransition(from: BattleStateName, to: BattleStateName): void {
  if (!canTransition(from, to)) throw new InvalidTransitionError(from, to);
}
