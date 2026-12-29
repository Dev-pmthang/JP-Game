import type { BattleEvent, HitInfo } from '../core/battle/types';
import type { StageCue } from '../core/versus/protocol';

/** What the page can do with a running stage. Kept free of Phaser so it can be imported anywhere. */
export interface StageHandle {
  /** Shows a battle event. Events that have no visual are ignored. */
  handleEvent(event: BattleEvent | StageCue): void;
  /**
   * How long after it is handed to `handleEvent` a blow is seen to land, in
   * milliseconds. A page may keep showing the old HP until then. A stage
   * that lands its blows at once leaves this out.
   */
  impactDelayMs?(hit: HitInfo): number;
  destroy(): void;
}
