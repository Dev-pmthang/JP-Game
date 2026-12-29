import type { SideId } from '../core/battle/side';
import type { CharacterVisual } from '../core/schemas/character';
import { planArena } from './arena/plan';
import type { StageHandle } from './StageHandle';

export interface StageOptions {
  fighters: Record<SideId, CharacterVisual>;
  /** The player asked the system for less motion: no camera moves, no shake and no screen flash. */
  reducedMotion: boolean;
  /**
   * How much of the stage's height, from the top, is covered by the page
   * (the fighters' cards): 0 to 0.5. The fighters are kept below it.
   */
  headroom?: number;
  onReady(): void;
  /** Called when the animation for an answer has finished playing. */
  onAttackAnimationComplete(): void;
}

/**
 * Starts a stage inside the given element and resolves with its handle.
 *
 * Fighters that have a jointed painting are shown on the 2.5D arena. When
 * they have none, when the browser has no WebGL 2, or when the artwork does
 * not load, the sprite stage is used instead: a battle is never left without
 * a stage because of its artwork. Each renderer is downloaded only when used.
 */
export async function createStage(parent: HTMLElement, options: StageOptions): Promise<StageHandle> {
  const sprites = async (): Promise<StageHandle> => (await import('./createPhaserStage')).createPhaserStage(parent, options);

  const plan = planArena(options.fighters);
  if (!plan) return sprites();

  let current: StageHandle | null = null;
  let destroyed = false;
  const fallBack = (cause: unknown): void => {
    console.warn('The jointed arena could not be shown; using the sprite stage.', cause);
    current?.destroy();
    current = null;
    void sprites().then((stage) => {
      if (destroyed) stage.destroy();
      else current = stage;
    });
  };

  try {
    const { createArenaStage } = await import('./arena/createArenaStage');
    current = createArenaStage(parent, { ...options, plan, onFail: fallBack });
  } catch (cause) {
    console.warn('The jointed arena could not be started; using the sprite stage.', cause);
    return sprites();
  }

  return {
    handleEvent: (event) => current?.handleEvent(event),
    impactDelayMs: (hit) => current?.impactDelayMs?.(hit) ?? 0,
    destroy() {
      destroyed = true;
      current?.destroy();
      current = null;
    },
  };
}
