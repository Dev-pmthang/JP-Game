import { useCallback, useEffect, useRef, useState } from 'react';
import { useBattleEnvironment } from '../../app/providers/BattleEnvironment';
import { createSoloBattle, type SoloBattleRequest } from '../../application/use-cases/createSoloBattle';
import type { BattleManager } from '../../core/battle/BattleManager';
import type { BattleEvent, BattleResult, BattleSnapshot } from '../../core/battle/types';
import type { AnswerId } from '../../core/schemas/question';

/** How long the ending stays on the stage before the results screen. */
export const RESULT_DELAY_MS = 2000;
/** Clocks on screen are refreshed at most this often; events refresh immediately. */
const PUBLISH_INTERVAL_MS = 80;

export interface UseBattleOptions extends Omit<SoloBattleRequest, 'seed'> {
  /** The battle starts once this is true (the stage is ready, or has failed). */
  enabled: boolean;
  /** Every battle event, for the renderer. */
  onEvent(event: BattleEvent): void;
  /** Called once, shortly after the battle ends by victory, defeat or draw. */
  onFinished(result: BattleResult): void;
}

export interface BattleController {
  snapshot: BattleSnapshot;
  answer(answerId: AnswerId): void;
  completeAnimation(): void;
  skipFeedback(): void;
  pause(): void;
  resume(): void;
  cancel(): void;
}

/**
 * Runs one Solo battle for the lifetime of the component: creates it, advances
 * it with the ticker, and republishes its snapshot to React. All rules stay in
 * the battle manager; this only relays commands and time.
 */
export function useBattle(options: UseBattleOptions): BattleController {
  const environment = useBattleEnvironment();
  const [battle] = useState<BattleManager>(() =>
    createSoloBattle({
      player: options.player,
      opponent: options.opponent,
      questionPacks: options.questionPacks,
      extraPackIds: options.extraPackIds,
      config: options.config,
      seed: environment.nextSeed(),
    }),
  );
  const [snapshot, setSnapshot] = useState<BattleSnapshot>(() => battle.getSnapshot());

  const handlers = useRef({ onEvent: options.onEvent, onFinished: options.onFinished });
  useEffect(() => {
    handlers.current = { onEvent: options.onEvent, onFinished: options.onFinished };
  });

  const { enabled } = options;
  const { ticker } = environment;

  useEffect(() => {
    if (!enabled) return;

    let sincePublish = 0;
    let sinceEnd = 0;
    let reported = false;
    const publish = (): void => {
      sincePublish = 0;
      setSnapshot(battle.getSnapshot());
    };

    const unsubscribe = battle.on((event) => {
      handlers.current.onEvent(event);
      publish();
    });
    battle.start();

    const stopTicker = ticker((elapsedMs) => {
      battle.update(elapsedMs);
      sincePublish += elapsedMs;
      if (sincePublish >= PUBLISH_INTERVAL_MS) publish();

      const { result } = battle.getSnapshot();
      if (result && result.reason !== 'cancelled' && !reported) {
        sinceEnd += elapsedMs;
        if (sinceEnd >= RESULT_DELAY_MS) {
          reported = true;
          handlers.current.onFinished(result);
        }
      }
    });

    const pauseWhenHidden = (): void => {
      if (document.hidden) battle.pause();
    };
    document.addEventListener('visibilitychange', pauseWhenHidden);

    return () => {
      stopTicker();
      unsubscribe();
      document.removeEventListener('visibilitychange', pauseWhenHidden);
    };
  }, [battle, enabled, ticker]);

  // Leaving the page stops the ticker, which freezes the battle; nothing keeps running.

  return {
    snapshot,
    answer: useCallback((answerId: AnswerId) => void battle.submitAnswer('left', answerId), [battle]),
    completeAnimation: useCallback(() => void battle.completeAnimation(), [battle]),
    skipFeedback: useCallback(() => void battle.skipFeedback(), [battle]),
    pause: useCallback(() => void battle.pause(), [battle]),
    resume: useCallback(() => void battle.resume(), [battle]),
    cancel: useCallback(() => void battle.cancel(), [battle]),
  };
}
