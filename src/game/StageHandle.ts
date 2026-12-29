import type { BattleEvent } from '../core/battle/types';
import type { StageCue } from '../core/versus/protocol';

/** What the page can do with a running stage. Kept free of Phaser so it can be imported anywhere. */
export interface StageHandle {
  /** Shows a battle event. Events that have no visual are ignored. */
  handleEvent(event: BattleEvent | StageCue): void;
  destroy(): void;
}
