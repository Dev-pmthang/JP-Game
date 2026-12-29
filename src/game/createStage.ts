import Phaser from 'phaser';
import type { SideId } from '../core/battle/side';
import type { CharacterVisual } from '../core/schemas/character';
import { StageScene } from './scenes/StageScene';

export interface StageOptions {
  fighters: Record<SideId, CharacterVisual>;
  onReady(): void;
}

export interface StageHandle {
  destroy(): void;
}

/**
 * Starts Phaser inside the given element. The canvas follows the element's
 * size, so the page layout decides how large the stage is.
 */
export function createStage(parent: HTMLElement, options: StageOptions): StageHandle {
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
    scene: new StageScene({ fighters: options.fighters, onReady: options.onReady }),
  });

  return {
    destroy: () => game.destroy(true),
  };
}
