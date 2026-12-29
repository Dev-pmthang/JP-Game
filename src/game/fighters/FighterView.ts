import type { AnimationState } from '../../core/schemas/character';

/**
 * What the stage needs from a fighter's visual, however it is drawn.
 * A procedural fighter and a sprite-sheet fighter both implement this, so
 * swapping art never touches the scene or the battle rules.
 */
export interface FighterView {
  /** Places the fighter: feet at (x, y), drawn at the given scale. */
  setHome(x: number, y: number, scale: number): void;
  /** Starts a looping or one-shot animation state. Unsupported states fall back to idle. */
  play(state: AnimationState): void;
  destroy(): void;
}
