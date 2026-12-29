// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CharacterVisual } from '../../src/core/schemas/character';
import type { StageOptions } from '../../src/game/createStage';
import { StageHost, STAGE_START_TIMEOUT_MS, type StageStatus } from '../../src/game/StageHost';
import type { StageHandle } from '../../src/game/StageHandle';

// The component under test is the real one; only the renderer itself is replaced.
const fake = vi.hoisted(() => ({
  options: null as StageOptions | null,
  destroyed: 0,
  throwOnCreate: false,
}));

vi.mock('../../src/game/createStage', () => ({
  createStage: async (_parent: HTMLElement, options: StageOptions): Promise<StageHandle> => {
    if (fake.throwOnCreate) throw new Error('WebGL is not available');
    fake.options = options;
    return { handleEvent: () => undefined, destroy: () => void fake.destroyed++ };
  },
}));

const visual = { kind: 'procedural', palette: { primary: '#f00', secondary: '#0f0', glow: '#00f' }, style: { weapon: 'katana', hair: 'ponytail' } } as unknown as CharacterVisual;

let reports: [StageStatus, StageHandle | null][];
let finished: number;

function mount() {
  return render(
    <StageHost
      left={visual}
      right={visual}
      label="Arena"
      loadingText="Loading the arena"
      errorText="No arena"
      onStatusChange={(status, handle) => reports.push([status, handle])}
      onAttackAnimationComplete={() => finished++}
    />,
  );
}

/** Lets the dynamic import of the stage module resolve. */
const settle = () => act(() => vi.advanceTimersByTimeAsync(0));
const stageStatus = (): string | null => document.querySelector('[data-stage]')?.getAttribute('data-stage') ?? null;

beforeEach(() => {
  vi.useFakeTimers();
  reports = [];
  finished = 0;
  fake.options = null;
  fake.destroyed = 0;
  fake.throwOnCreate = false;
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('stage host', () => {
  it('shows a loading message until the stage reports ready, then hands over its handle', async () => {
    mount();
    expect(stageStatus()).toBe('loading');
    expect(screen.getByRole('status').textContent).toBe('Loading the arena');
    expect(screen.getByRole('img', { name: 'Arena' })).toBeTruthy();

    await settle();
    expect(reports).toEqual([]);
    act(() => fake.options?.onReady());

    expect(stageStatus()).toBe('ready');
    expect(screen.queryByRole('status')).toBeNull();
    expect(reports).toHaveLength(1);
    expect(reports[0]?.[0]).toBe('ready');
    expect(typeof reports[0]?.[1]?.handleEvent).toBe('function');
  });

  it('passes on the end of each attack animation', async () => {
    mount();
    await settle();
    act(() => fake.options?.onReady());
    fake.options?.onAttackAnimationComplete();
    fake.options?.onAttackAnimationComplete();
    expect(finished).toBe(2);
  });

  it('reports an error when the stage cannot be created', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    fake.throwOnCreate = true;
    mount();
    await settle();

    expect(stageStatus()).toBe('error');
    expect(screen.getByRole('status').textContent).toBe('No arena');
    expect(reports).toEqual([['error', null]]);
    expect(log).toHaveBeenCalled();
  });

  it('gives up on a stage that never starts, and ignores it if it starts later', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    mount();
    await settle();

    await act(() => vi.advanceTimersByTimeAsync(STAGE_START_TIMEOUT_MS - 1));
    expect(stageStatus()).toBe('loading');
    expect(reports).toEqual([]);

    await act(() => vi.advanceTimersByTimeAsync(1));
    expect(stageStatus()).toBe('error');
    expect(reports).toEqual([['error', null]]);
    expect(log).toHaveBeenCalledWith('The stage did not start in time; continuing without it.');

    act(() => fake.options?.onReady());
    expect(stageStatus()).toBe('error');
    expect(reports).toHaveLength(1);
  });

  it('does not time out a stage that started in time', async () => {
    mount();
    await settle();
    act(() => fake.options?.onReady());
    await act(() => vi.advanceTimersByTimeAsync(STAGE_START_TIMEOUT_MS * 2));
    expect(stageStatus()).toBe('ready');
    expect(reports).toHaveLength(1);
  });

  it('destroys the stage when it is removed, and says so', async () => {
    const view = mount();
    await settle();
    act(() => fake.options?.onReady());
    view.unmount();

    expect(fake.destroyed).toBe(1);
    expect(reports.at(-1)).toEqual(['loading', null]);
    // Nothing fires later.
    await vi.advanceTimersByTimeAsync(STAGE_START_TIMEOUT_MS * 2);
    expect(reports).toHaveLength(2);
  });
});

describe('reduced motion', () => {
  it('tells the stage to stay calm when the system asks for less motion, and not otherwise', async () => {
    mount();
    await settle();
    expect(fake.options?.reducedMotion).toBe(false);
    cleanup();

    const matchMedia = vi.fn((query: string) => ({ matches: query === '(prefers-reduced-motion: reduce)' }));
    vi.stubGlobal('matchMedia', matchMedia);
    try {
      mount();
      await settle();
      expect(matchMedia).toHaveBeenCalledWith('(prefers-reduced-motion: reduce)');
      expect(fake.options?.reducedMotion).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});