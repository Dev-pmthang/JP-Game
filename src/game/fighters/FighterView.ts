export interface AttackOptions {
  /** How far to move toward the opponent, in stage pixels. */
  lunge: number;
  /** The fighter's special move: artwork with a skill clip shows it instead of the ordinary attack. */
  special?: boolean;
  /** Called at the moment the blow should land (or the projectile should leave). */
  onImpact(): void;
  /** Called when the fighter is back in place. */
  onComplete(): void;
}

/**
 * What the stage needs from a fighter's visual, however it is drawn.
 * A procedural fighter and a sprite-sheet fighter both implement this, so
 * swapping art never touches the scene or the battle rules.
 */
export interface FighterView {
  /** True when the fighter attacks from a distance and the stage should draw a projectile. */
  readonly ranged: boolean;
  /** Places the fighter: feet at (x, y), drawn at the given scale. */
  setHome(x: number, y: number, scale: number): void;
  /** Feet position and scale, as last set by `setHome`. */
  getHome(): { x: number; y: number; scale: number };
  playIdle(): void;
  playAttack(options: AttackOptions): void;
  playHit(): void;
  /** Stays down until the stage is destroyed. */
  playDefeat(): void;
  /** Loops until the stage is destroyed. */
  playVictory(): void;
  destroy(): void;
}
