import { describe, expect, it } from 'vitest';
import {
  allowedTransitions,
  assertTransition,
  BATTLE_STATES,
  canTransition,
  InvalidTransitionError,
  isPausable,
  isTerminal,
  TERMINAL_STATES,
  type BattleStateName,
} from '../../src/core/battle/stateMachine';

describe('battle state machine', () => {
  it('allows exactly the documented transitions', () => {
    const table = Object.fromEntries(BATTLE_STATES.map((state) => [state, [...allowedTransitions(state)].sort()]));
    expect(table).toEqual({
      idle: ['cancelled', 'preparing'],
      preparing: ['cancelled', 'paused', 'questionActive'],
      questionActive: ['answerResolving', 'cancelled', 'defeat', 'draw', 'paused', 'victory'],
      answerResolving: ['attackAnimation'],
      attackAnimation: ['cancelled', 'defeat', 'draw', 'feedback', 'paused', 'victory'],
      feedback: ['cancelled', 'nextQuestion', 'paused'],
      nextQuestion: ['defeat', 'draw', 'questionActive', 'victory'],
      paused: ['attackAnimation', 'cancelled', 'feedback', 'preparing', 'questionActive'],
      victory: [],
      defeat: [],
      draw: [],
      cancelled: [],
    });
  });

  it('agrees with the table for every pair of states', () => {
    for (const from of BATTLE_STATES) {
      for (const to of BATTLE_STATES) {
        expect(canTransition(from, to)).toBe(allowedTransitions(from).includes(to));
      }
    }
  });

  it.each<[BattleStateName, BattleStateName]>([
    ['idle', 'questionActive'],
    ['idle', 'victory'],
    ['preparing', 'attackAnimation'],
    ['questionActive', 'feedback'],
    ['questionActive', 'questionActive'],
    ['answerResolving', 'feedback'],
    ['attackAnimation', 'questionActive'],
    ['feedback', 'questionActive'],
    ['feedback', 'victory'],
    ['paused', 'victory'],
    ['paused', 'idle'],
    ['victory', 'idle'],
    ['defeat', 'questionActive'],
    ['cancelled', 'preparing'],
  ])('rejects %s → %s', (from, to) => {
    expect(canTransition(from, to)).toBe(false);
    expect(() => assertTransition(from, to)).toThrow(InvalidTransitionError);
  });

  it('describes a rejected transition', () => {
    try {
      assertTransition('feedback', 'victory');
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(InvalidTransitionError);
      expect(error).toMatchObject({ from: 'feedback', to: 'victory', message: 'Invalid battle state transition: feedback → victory' });
    }
  });

  it('has no way out of a finished battle', () => {
    for (const state of TERMINAL_STATES) {
      expect(isTerminal(state)).toBe(true);
      expect(allowedTransitions(state)).toEqual([]);
    }
    expect(BATTLE_STATES.filter(isTerminal)).toEqual([...TERMINAL_STATES]);
  });

  it('can reach every state from idle, and can always be cancelled before it ends', () => {
    const reached = new Set<BattleStateName>(['idle']);
    const queue: BattleStateName[] = ['idle'];
    while (queue.length > 0) {
      for (const next of allowedTransitions(queue.pop() as BattleStateName)) {
        if (!reached.has(next)) {
          reached.add(next);
          queue.push(next);
        }
      }
    }
    expect([...reached].sort()).toEqual([...BATTLE_STATES].sort());

    for (const state of BATTLE_STATES) {
      // The two decision points are passed through instantly, so nothing can interrupt them.
      const interruptible = !isTerminal(state) && state !== 'answerResolving' && state !== 'nextQuestion';
      expect(canTransition(state, 'cancelled')).toBe(interruptible);
    }
  });

  it('pauses only where time is passing, and resumes only into those states', () => {
    const pausable: readonly BattleStateName[] = BATTLE_STATES.filter(isPausable);
    expect(pausable).toEqual(['preparing', 'questionActive', 'attackAnimation', 'feedback']);
    for (const state of BATTLE_STATES) {
      expect(canTransition(state, 'paused')).toBe(pausable.includes(state));
      expect(canTransition('paused', state)).toBe(pausable.includes(state) || state === 'cancelled');
    }
  });
});
