import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { HitInfo } from '../../src/core/battle/types';
import { CharacterVisualSchema, type CharacterVisual } from '../../src/core/schemas/character';
import type { ArenaStageOptions } from '../../src/game/arena/createArenaStage';
import { createStage, type StageOptions } from '../../src/game/createStage';
import type { StageHandle } from '../../src/game/StageHandle';

// Both renderers are replaced: this is about which one is chosen, and what happens when one cannot run.
const fake = vi.hoisted(() => ({
  arena: { made: 0, destroyed: 0, events: 0, throws: false, options: null as ArenaStageOptions | null },
  sprites: { made: 0, destroyed: 0, events: 0 },
}));

vi.mock('../../src/game/arena/createArenaStage', () => ({
  createArenaStage: (_parent: HTMLElement, options: ArenaStageOptions): StageHandle => {
    if (fake.arena.throws) throw new Error('WebGL 2 is not available');
    fake.arena.made += 1;
    fake.arena.options = options;
    return { handleEvent: () => void fake.arena.events++, destroy: () => void fake.arena.destroyed++, impactDelayMs: () => 565 };
  },
}));
vi.mock('../../src/game/createPhaserStage', () => ({
  createPhaserStage: (): StageHandle => {
    fake.sprites.made += 1;
    return { handleEvent: () => void fake.sprites.events++, destroy: () => void fake.sprites.destroyed++ };
  },
}));

const visual = (extra: Record<string, unknown> = {}): CharacterVisual =>
  CharacterVisualSchema.parse({ palette: { primary: '#ff0000', secondary: '#00ff00', glow: '#0000ff' }, ...extra });
const jointed = (key: string): CharacterVisual =>
  visual({ arenaLayers: 'backgrounds/shrine', rig: { key, layers: `${key}/layers.webp`, relief: `${key}/relief.webp` } });

const parent = {} as HTMLElement;
const options = (left: CharacterVisual, right: CharacterVisual): StageOptions => ({
  fighters: { left, right },
  reducedMotion: false,
  onReady: () => undefined,
  onAttackAnimationComplete: () => undefined,
});
const ended = { type: 'battleEnded', result: { winner: null, reason: 'time' } } as const;
const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(() => {
  fake.arena = { made: 0, destroyed: 0, events: 0, throws: false, options: null };
  fake.sprites = { made: 0, destroyed: 0, events: 0 };
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

describe('choosing a stage', () => {
  it('shows two jointed fighters on the arena, and passes on what the arena knows about its timing', async () => {
    const stage = await createStage(parent, options(jointed('momo'), jointed('yuki')));
    expect([fake.arena.made, fake.sprites.made]).toEqual([1, 0]);
    expect(fake.arena.options?.plan.fighters.left.rig).toBe(0);
    expect(fake.arena.options?.plan.fighters.right.rig).toBe(1);
    stage.handleEvent(ended);
    expect(fake.arena.events).toBe(1);
    expect(stage.impactDelayMs?.({} as HitInfo)).toBe(565);
    stage.destroy();
    expect(fake.arena.destroyed).toBe(1);
  });

  it('uses the sprite stage when a fighter has no jointed painting', async () => {
    const stage = await createStage(parent, options(jointed('momo'), visual()));
    expect([fake.arena.made, fake.sprites.made]).toEqual([0, 1]);
    stage.handleEvent(ended);
    expect(fake.sprites.events).toBe(1);
  });

  it('uses the sprite stage when the arena cannot start, as without WebGL 2', async () => {
    fake.arena.throws = true;
    const stage = await createStage(parent, options(jointed('momo'), jointed('yuki')));
    expect([fake.arena.made, fake.sprites.made]).toEqual([0, 1]);
    expect(console.warn).toHaveBeenCalledTimes(1);
    stage.handleEvent(ended);
    expect(fake.sprites.events).toBe(1);
  });

  it('replaces the arena with the sprite stage when its artwork does not load', async () => {
    const stage = await createStage(parent, options(jointed('momo'), jointed('yuki')));
    fake.arena.options?.onFail(new Error('404'));
    await settle();
    expect(fake.arena.destroyed).toBe(1);
    expect(fake.sprites.made).toBe(1);
    stage.handleEvent(ended);
    expect([fake.arena.events, fake.sprites.events]).toEqual([0, 1]);
    // The sprite stage lands its blows at once.
    expect(stage.impactDelayMs?.({} as HitInfo)).toBe(0);
    stage.destroy();
    expect(fake.sprites.destroyed).toBe(1);
  });

  it('does not leave a sprite stage behind when the page goes while it is being swapped in', async () => {
    const stage = await createStage(parent, options(jointed('momo'), jointed('yuki')));
    fake.arena.options?.onFail(new Error('404'));
    stage.destroy();
    await settle();
    expect([fake.sprites.made, fake.sprites.destroyed]).toEqual([1, 1]);
  });
});
