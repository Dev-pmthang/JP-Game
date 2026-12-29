// @vitest-environment jsdom
import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AudioPlayer, SoundLevels, SoundOptions } from '../../src/application/ports/AudioPlayer';
import { useAppStore } from '../../src/application/store/appStore';
import { manualClock, questionsById, renderApp, resetApp, withConfig, workingStorage, type ManualClock } from './helpers/app';

const stage = vi.hoisted(() => ({ finishAnimation: (): void => undefined, impactDelay: 565 }));

vi.mock('../../src/game/BattleStage', async () => {
  const { useEffect } = await import('react');
  return {
    BattleStage: (props: { label: string; onStatusChange?: (status: string, handle: unknown) => void; onAttackAnimationComplete?: () => void }) => {
      useEffect(() => {
        stage.finishAnimation = () => props.onAttackAnimationComplete?.();
        props.onStatusChange?.('ready', { handleEvent: () => undefined, impactDelayMs: () => stage.impactDelay, destroy: () => undefined });
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, []);
      return <div role="img" aria-label={props.label} />;
    },
  };
});

/** A player that writes down what it is asked to do. */
function recorder() {
  const heard = {
    unlocked: 0,
    levels: [] as SoundLevels[],
    tracks: [] as (string | null)[],
    played: [] as [string, SoundOptions | undefined][],
    suspended: 0,
    resumed: 0,
  };
  const player: AudioPlayer = {
    unlock: () => void heard.unlocked++,
    setLevels: (levels) => void heard.levels.push(levels),
    play: (cue, options) => void heard.played.push([cue, options]),
    music: (track) => void heard.tracks.push(track),
    suspend: () => void heard.suspended++,
    resume: () => void heard.resumed++,
    dispose: () => undefined,
  };
  return { heard, player };
}

let clock: ManualClock;
let sound: ReturnType<typeof recorder>;

beforeEach(() => {
  resetApp();
  useAppStore.setState({ selection: { playerId: 'momo', opponentId: 'yuki' } });
  clock = manualClock();
  sound = recorder();
  stage.impactDelay = 565;
});
afterEach(cleanup);

const cues = (): string[] => sound.heard.played.map(([cue]) => cue);
const correctId = (): string => questionsById.get(screen.getByTestId('question-text').getAttribute('data-question-id') ?? '')?.correctAnswer ?? '';
const answer = (id: string): void => {
  const button = document.querySelector<HTMLButtonElement>(`button[data-answer-id="${id}"]`);
  if (!button) throw new Error('No answer button ' + id);
  fireEvent.click(button);
};
const next = (): void => {
  act(() => stage.finishAnimation());
  fireEvent.click(screen.getByRole('button', { name: /Tiếp tục/ }));
};

async function openBattle(options: Parameters<typeof renderApp>[0] = {}): Promise<void> {
  renderApp({ path: '/battle', clock, audio: sound.player, ...options });
  await waitFor(() => expect(screen.getByTestId('battle').getAttribute('data-battle-state')).toBe('preparing'));
  clock.advance(1500);
  await screen.findByTestId('question-text');
}

describe('sound in the game', () => {
  it('uses the loudness of the settings, plays the menu tune, and unlocks on the first press', async () => {
    renderApp({ audio: sound.player });
    await screen.findByText('日本語クイズバトル');
    expect(sound.heard.levels.at(-1)).toEqual({ music: 0.5, effects: 0.8 });
    expect(sound.heard.tracks.at(-1)).toBe('menu');
    expect(sound.heard.unlocked).toBe(0);
    fireEvent.pointerDown(document.body);
    expect(sound.heard.unlocked).toBe(1);
    fireEvent.keyDown(document.body, { key: 'Tab' });
    expect(sound.heard.unlocked).toBe(2);
  });

  it('is silent where the settings switch it off, keeping the loudness for later', async () => {
    renderApp({ audio: sound.player, repository: withConfig({ game: { music: false, musicVolume: 0.9, soundEffects: false } }) });
    await screen.findByText('日本語クイズバトル');
    expect(sound.heard.levels.at(-1)).toEqual({ music: 0, effects: 0 });
  });

  it('pauses with the page and comes back with it', async () => {
    renderApp({ audio: sound.player });
    await screen.findByText('日本語クイズバトル');
    const hidden = vi.spyOn(document, 'hidden', 'get');
    hidden.mockReturnValue(true);
    fireEvent(document, new Event('visibilitychange'));
    expect([sound.heard.suspended, sound.heard.resumed]).toEqual([1, 0]);
    hidden.mockReturnValue(false);
    fireEvent(document, new Event('visibilitychange'));
    expect([sound.heard.suspended, sound.heard.resumed]).toEqual([1, 1]);
    hidden.mockRestore();
  });

  it('plays battle music in a battle, and the sounds of each blow timed to the stage', async () => {
    await openBattle({ repository: withConfig({ battle: { enemyHP: 5000 } }) });
    expect(sound.heard.tracks.at(-1)).toBe('battle');

    answer(correctId());
    expect(sound.heard.played).toEqual([
      ['correct', { colour: 'slash', delayMs: 0, lengthMs: undefined }],
      ['swing', { colour: 'slash', delayMs: 0, lengthMs: undefined }],
      ['hit', { colour: 'slash', delayMs: 565, lengthMs: undefined }],
    ]);
    next();

    // A wrong answer: the buzz, and the opponent's blow in the opponent's colour.
    sound.heard.played.length = 0;
    answer(['A', 'B', 'C', 'D'].find((id) => id !== correctId()) ?? '');
    expect(cues()).toEqual(['wrong', 'swing', 'hit']);
    expect(sound.heard.played[1]?.[1]?.colour).toBe('arcane');
    next();

    // Third right answer in a row is the skill; the fifth the ultimate, which builds up until it lands.
    for (const expected of [['correct', 'swing', 'hit'], ['correct', 'swing', 'hit'], ['correct', 'skill', 'skillHit']]) {
      sound.heard.played.length = 0;
      answer(correctId());
      expect(cues()).toEqual(expected);
      next();
    }
    sound.heard.played.length = 0;
    answer(correctId());
    next();
    sound.heard.played.length = 0;
    stage.impactDelay = 1665;
    answer(correctId());
    expect(sound.heard.played.slice(1)).toEqual([
      ['ultimateCharge', { colour: 'slash', delayMs: 0, lengthMs: 1665 }],
      ['ultimateHit', { colour: 'slash', delayMs: 1665, lengthMs: undefined }],
    ]);
  });

  it('plays the finisher and then the victory jingle, and goes back to the menu tune', async () => {
    await openBattle({ repository: withConfig({ battle: { enemyHP: 10 } }) });
    stage.impactDelay = 2400;
    answer(correctId());
    expect(cues()).toEqual(['correct', 'finisherCharge', 'finisherHit']);
    act(() => stage.finishAnimation());
    await waitFor(() => expect(cues().at(-1)).toBe('victory'));
    // The results screen is a menu again.
    clock.advance(10_000);
    await screen.findByTestId('result-headline');
    await waitFor(() => expect(sound.heard.tracks.at(-1)).toBe('menu'));
    expect(sound.heard.tracks.filter((track) => track === 'battle')).toHaveLength(1);
  });

  it('plays the defeat jingle when the player is knocked out', async () => {
    await openBattle({ repository: withConfig({ battle: { playerHP: 10 } }) });
    answer(['A', 'B', 'C', 'D'].find((id) => id !== correctId()) ?? '');
    act(() => stage.finishAnimation());
    await waitFor(() => expect(cues().at(-1)).toBe('defeat'));
  });

  it('plays a move on the fighters page without a chime, since nothing is being answered', async () => {
    renderApp({ path: '/fighters', audio: sound.player });
    await waitFor(() => expect((screen.getAllByRole('button', { name: /^Thử chiêu / })[0] as HTMLButtonElement).disabled).toBe(false));
    expect(sound.heard.tracks.at(-1)).toBe('menu');
    fireEvent.click(screen.getByRole('button', { name: 'Thử chiêu Bão Hoa' }));
    expect(sound.heard.played).toEqual([
      ['skill', { colour: 'slash', delayMs: 0, lengthMs: undefined }],
      ['skillHit', { colour: 'slash', delayMs: 565, lengthMs: undefined }],
    ]);
  });
});

describe('the sound settings', () => {
  const slider = (name: string): HTMLInputElement => document.querySelector<HTMLInputElement>(`input[name="${name}"]`) as HTMLInputElement;

  it('lets the player hear a change before saving it, and saves it without touching the difficulty', async () => {
    const storage = workingStorage();
    renderApp({ path: '/settings', audio: sound.player, storage });
    await screen.findByRole('group', { name: 'Âm thanh' });
    expect(slider('musicVolume').value).toBe('50');
    expect(slider('effectsVolume').value).toBe('80');
    expect((screen.getByRole('checkbox', { name: 'Nhạc nền' }) as HTMLInputElement).checked).toBe(true);

    fireEvent.change(slider('musicVolume'), { target: { value: '20' } });
    expect(sound.heard.levels.at(-1)).toEqual({ music: 0.2, effects: 0.8 });
    fireEvent.click(screen.getByRole('checkbox', { name: 'Hiệu ứng âm thanh khi ra chiêu' }));
    expect(sound.heard.levels.at(-1)).toEqual({ music: 0.2, effects: 0 });
    // A switch that is off keeps its slider's value but locks it, and there is nothing to try.
    expect(slider('effectsVolume').disabled).toBe(true);
    expect((screen.getByRole('button', { name: 'Nghe thử hiệu ứng' }) as HTMLButtonElement).disabled).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }));
    await waitFor(async () => expect(await storage.settings.load()).not.toBeNull());
    const saved = await storage.settings.load();
    expect(saved?.game).toMatchObject({ music: true, musicVolume: 0.2, soundEffects: false, effectsVolume: 0.8 });
    expect(saved?.difficulty).toBe('normal');
  });

  it('plays an example on request, and goes back to the saved loudness when the page is left unsaved', async () => {
    const view = renderApp({ path: '/settings', audio: sound.player });
    await screen.findByRole('group', { name: 'Âm thanh' });
    fireEvent.click(screen.getByRole('button', { name: 'Nghe thử hiệu ứng' }));
    expect(cues()).toEqual(['correct', 'skillHit']);

    fireEvent.change(slider('effectsVolume'), { target: { value: '100' } });
    expect(sound.heard.levels.at(-1)).toEqual({ music: 0.5, effects: 1 });
    fireEvent.click(screen.getByRole('link', { name: /Quay lại/ }));
    await screen.findByText('日本語クイズバトル');
    expect(sound.heard.levels.at(-1)).toEqual({ music: 0.5, effects: 0.8 });
    view.unmount();
  });
});
