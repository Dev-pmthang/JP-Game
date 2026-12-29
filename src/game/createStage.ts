import Phaser from 'phaser';
import type { SideId } from '../core/battle/side';
import type { BattleEvent } from '../core/battle/types';
import type { CharacterVisual } from '../core/schemas/character';
import { StageScene } from './scenes/StageScene';
import type { StageHandle } from './StageHandle';
import type { StageCue } from '../core/versus/protocol';

export interface StageOptions {
  fighters: Record<SideId, CharacterVisual>;
  /** The player asked the system for less motion: no camera shake and no screen flash. */
  reducedMotion: boolean;
  onReady(): void;
  /** Called when the animation for an answer has finished playing. */
  onAttackAnimationComplete(): void;
}

/**
 * Starts Phaser inside the given element. The canvas follows the element's
 * size, so the page layout decides how large the stage is.
 */
export function createStage(parent: HTMLElement, options: StageOptions): StageHandle {
  let ready = false;
  let destroyed = false;
  const waiting: (BattleEvent | StageCue)[] = [];

  const scene = new StageScene({
    fighters: options.fighters,
    reducedMotion: options.reducedMotion,
    onReady: () => {
      ready = true;
      for (const event of waiting.splice(0)) play(event);
      options.onReady();
    },
  });

  function play(event: BattleEvent | StageCue): void {
    if (event.type === 'answerResolved') {
      scene.playHit(event.resolution.hit, () => {
        if (!destroyed) options.onAttackAnimationComplete();
      });
    } else if (event.type === 'battleEnded') {
      scene.playEnding(event.result);
    }
  }

  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    backgroundColor: '#070318',
    banner: false,
    audio: { noAudio: true },
    render: { antialias: true },
    scale: {
      mode: Phaser.Scale.RESIZE,
      width: Math.max(1, parent.clientWidth),
      height: Math.max(1, parent.clientHeight),
    },
    scene,
  });

  return {
    handleEvent(event) {
      if (destroyed) return;
      if (ready) play(event);
      else waiting.push(event);
    },
    destroy() {
      destroyed = true;
      game.destroy(true);
    },
  };
}
