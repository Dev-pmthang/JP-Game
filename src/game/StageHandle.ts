import type { BattleEvent } from '../core/battle/types';

/** What the page can do with a running stage. Kept free of Phaser so it can be imported anywhere. */
export interface StageHandle {
  /** Shows a battle event. Events that have no visual are ignored. */
  handleEvent(event: BattleEvent): void;
  destroy(): void;
}
