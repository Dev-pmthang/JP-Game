import { createContext, useContext } from 'react';
import { frameTicker, steadyTicker, type Ticker } from '../../application/services/ticker';

export interface BattleEnvironment {
  /** Drives battle time. */
  ticker: Ticker;
  /** Drives a two-player battle, which must go on while the tab is in the background. Default: `ticker`. */
  steadyTicker?: Ticker;
  /** Supplies the seed for a new battle: question order, answer order and critical hits. */
  nextSeed(): number;
}

const defaults: BattleEnvironment = {
  ticker: frameTicker,
  steadyTicker,
  nextSeed: () => Date.now() >>> 0,
};

const BattleEnvironmentContext = createContext<BattleEnvironment>(defaults);

/** Replaces the clock and the seed, so tests can run a battle deterministically. */
export const BattleEnvironmentProvider = BattleEnvironmentContext.Provider;

export function useBattleEnvironment(): BattleEnvironment {
  return useContext(BattleEnvironmentContext);
}
