import { afterEach, describe, expect, it, vi } from 'vitest';
import { Emitter } from '../../src/core/util/emitter';
import { CORRECT, makeBattle, WRONG } from './helpers/battleFixture';

afterEach(() => vi.restoreAllMocks());

describe('a listener that throws', () => {
  it('does not stop the other listeners, and is reported', () => {
    const reported: unknown[] = [];
    const emitter = new Emitter<number>((error) => reported.push(error));
    const received: number[] = [];
    const failure = new Error('renderer broke');
    emitter.on(() => {
      throw failure;
    });
    emitter.on((value) => received.push(value));

    expect(() => emitter.emit(1)).not.toThrow();
    emitter.emit(2);
    expect(received).toEqual([1, 2]);
    expect(reported).toEqual([failure, failure]);
  });

  it('is reported on the console by default', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const emitter = new Emitter<string>();
    emitter.on(() => {
      throw new Error('boom');
    });
    emitter.emit('x');
    expect(log).toHaveBeenCalledTimes(1);
  });

  // Found in Phase 3: an animation error thrown from a battle event left the
  // battle with the answer recorded but the state not advanced.
  it('cannot leave a battle half-updated', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { battle, toFirstQuestion, toNextQuestion } = makeBattle();
    battle.on(() => {
      throw new Error('renderer broke');
    });

    toFirstQuestion();
    expect(battle.getSnapshot().state).toBe('questionActive');

    expect(battle.submitAnswer('left', WRONG).ok).toBe(true);
    let snapshot = battle.getSnapshot();
    expect(snapshot.state).toBe('attackAnimation');
    expect(snapshot.sides.left.hp).toBe(970);
    expect(snapshot.roundResolutions.left?.outcome).toBe('incorrect');

    toNextQuestion();
    snapshot = battle.getSnapshot();
    expect(snapshot.state).toBe('questionActive');
    expect(snapshot.round).toBe(2);
    expect(snapshot.roundResolutions).toEqual({});

    expect(battle.submitAnswer('left', CORRECT).ok).toBe(true);
    expect(battle.getSnapshot().sides.right.hp).toBeLessThan(1000);
    expect(log).toHaveBeenCalled();
  });
});
