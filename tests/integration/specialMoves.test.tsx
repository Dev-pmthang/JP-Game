// @vitest-environment jsdom
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAppStore } from '../../src/application/store/appStore';
import type { BattleEvent } from '../../src/core/battle/types';
import { CALLOUT_MS } from '../../src/components/battle/SkillCallout';
import { manualClock, questionsById, renderApp, resetApp, withConfig, type ManualClock } from './helpers/app';

// The same stand-in for the Phaser stage as the battle tests use.
const stage = vi.hoisted(() => ({
  events: [] as BattleEvent[],
  finishAnimation: (): void => undefined,
  fail: false,
}));

vi.mock('../../src/game/PhaserStage', async () => {
  const { useEffect } = await import('react');
  return {
    PhaserStage: (props: {
      label: string;
      onStatusChange?: (status: string, handle: unknown) => void;
      onAttackAnimationComplete?: () => void;
    }) => {
      useEffect(() => {
        stage.finishAnimation = () => props.onAttackAnimationComplete?.();
        if (stage.fail) props.onStatusChange?.('error', null);
        else props.onStatusChange?.('ready', { handleEvent: (event: BattleEvent) => stage.events.push(event), destroy: () => undefined });
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, []);
      return <div role="img" aria-label={props.label} />;
    },
  };
});

let clock: ManualClock;

beforeEach(() => {
  resetApp();
  useAppStore.setState({ selection: { playerId: 'akari', opponentId: 'ren' } });
  stage.events = [];
  stage.fail = false;
  clock = manualClock();
});
afterEach(cleanup);

const answerButton = (id: string): HTMLButtonElement => {
  const button = document.querySelector<HTMLButtonElement>(`button[data-answer-id="${id}"]`);
  if (!button) throw new Error(`No answer button ${id}`);
  return button;
};
const correctId = (): string =>
  questionsById.get(screen.getByTestId('question-text').getAttribute('data-question-id') ?? '')?.correctAnswer ?? '';
const wrongId = (): string => ['A', 'B', 'C', 'D'].find((id) => id !== correctId()) ?? '';
const meter = (): number => Number(screen.getByTestId('special-meter').getAttribute('aria-valuenow'));
const callout = (): HTMLElement | null => screen.queryByTestId('skill-callout');
const lastHit = () => {
  const event = stage.events.filter((candidate) => candidate.type === 'answerResolved').at(-1);
  if (event?.type !== 'answerResolved') throw new Error('No blow has been played');
  return event.resolution.hit;
};

async function openBattle(options: Parameters<typeof renderApp>[0] = {}): Promise<void> {
  renderApp({ path: '/battle', clock, ...options });
  await waitFor(() => expect(screen.getByTestId('battle').getAttribute('data-battle-state')).toBe('preparing'));
  clock.advance(1500);
  await screen.findByTestId('question-text');
}

/** Answers the question on screen, then plays the attack out and moves on to the next question. */
function answer(correctly: boolean): void {
  fireEvent.click(answerButton(correctly ? correctId() : wrongId()));
  act(() => stage.finishAnimation());
  fireEvent.click(screen.getByRole('button', { name: /Tiếp tục/ }));
}

describe('special moves in a battle', () => {
  it('names each move as it is used and fills the meter towards the special move', async () => {
    await openBattle();
    expect(meter()).toBe(0);
    expect(screen.getByTestId('special-meter').getAttribute('aria-valuemax')).toBe('3');
    expect(callout()).toBeNull();

    answer(true);
    expect(meter()).toBe(1);
    expect(callout()?.textContent).toContain('Hỏa trảm');
    expect(callout()?.getAttribute('data-special')).toBe('false');
    expect(callout()?.textContent).not.toContain('Chiêu đặc biệt!');
    expect(lastHit().critical).toBe(false);

    answer(true);
    expect(meter()).toBe(2);

    answer(true);
    expect(meter()).toBe(3);
    expect(callout()?.textContent).toContain('Chiêu đặc biệt!');
    expect(callout()?.textContent).toContain('Hồng liên thập tự trảm');
    // The Japanese name is shown without its reading marks.
    expect(callout()?.querySelector('[lang="ja"]')?.textContent).toBe('紅蓮十字斬り');
    expect(callout()?.getAttribute('data-special')).toBe('true');
    expect(lastHit()).toMatchObject({ critical: true, combo: 3, attacker: 'left' });
    expect(lastHit().skill?.id).toBe('crimson_cross');

    // The fourth answer starts on the next special.
    answer(true);
    expect(meter()).toBe(1);
    expect(lastHit().skill?.id).toBe('flame_slash');
  });

  it('empties the meter on a wrong answer and does not announce the opponent\'s penalty blow as a move', async () => {
    await openBattle();
    answer(true);
    answer(true);
    expect(meter()).toBe(2);

    answer(false);
    expect(meter()).toBe(0);
    expect(lastHit().kind).toBe('penalty');
    expect(callout()).toBeNull();
  });

  it('takes the name of the move away again after a moment', async () => {
    await openBattle();
    answer(true);
    expect(callout()).not.toBeNull();
    await waitFor(() => expect(callout()).toBeNull(), { timeout: CALLOUT_MS + 1500 });
  });

  it('shows no meter when special moves are switched off', async () => {
    await openBattle({ repository: withConfig({ damage: { specialEvery: 0 } }) });
    expect(screen.queryByTestId('special-meter')).toBeNull();
    answer(true);
    answer(true);
    answer(true);
    expect(lastHit().critical).toBe(false);
  });
});

describe('the fighters page', () => {
  const openFighters = async (): Promise<void> => {
    renderApp({ path: '/fighters', clock });
    await screen.findByRole('heading', { name: 'Đấu sĩ & chiêu thức' });
    await waitFor(() => expect((screen.getAllByRole('button', { name: /^Thử chiêu / })[0] as HTMLButtonElement).disabled).toBe(false));
  };
  const tryButton = (move: string): HTMLButtonElement => screen.getByRole('button', { name: `Thử chiêu ${move}` });

  it('is reached from the main menu', async () => {
    renderApp({ path: '/', clock });
    fireEvent.click(await screen.findByRole('link', { name: 'Đấu sĩ & chiêu thức' }));
    expect(await screen.findByRole('heading', { name: 'Đấu sĩ & chiêu thức' })).toBeTruthy();
  });

  it('lists the moves of the chosen fighter and says when each is used', async () => {
    await openFighters();
    const fighters = within(screen.getByRole('radiogroup', { name: 'Chọn đấu sĩ để xem' })).getAllByRole('radio');
    expect(fighters.map((radio) => radio.getAttribute('aria-checked'))).toEqual(['true', 'false']);

    const moves = within(screen.getByRole('region', { name: 'Chiêu thức của Akari' })).getAllByRole('listitem');
    expect(moves).toHaveLength(2);
    expect(moves[0]?.textContent).toContain('Hỏa trảm');
    expect(moves[0]?.textContent).toContain('Dùng mỗi khi bạn trả lời đúng.');
    expect(moves[1]?.textContent).toContain('Hồng liên thập tự trảm');
    expect(moves[1]?.textContent).toContain('Đặc biệt');
    expect(moves[1]?.textContent).toContain('Sức mạnh ×1.15');
    expect(moves[1]?.textContent).toContain('mỗi câu đúng thứ 3 liên tiếp (thứ 3, 6, 9…)');

    fireEvent.click(fighters[1] as HTMLElement);
    const other = within(await screen.findByRole('region', { name: 'Chiêu thức của Ren' })).getAllByRole('listitem');
    expect(other.map((item) => item.textContent?.includes('Lôi tiễn') || item.textContent?.includes('Vương miện lôi thần'))).toEqual([true, true]);
  });

  it('plays a move on the stage without any damage, and waits for it to finish before the next', async () => {
    await openFighters();
    fireEvent.click(tryButton('Hồng liên thập tự trảm'));

    expect(lastHit()).toMatchObject({ kind: 'attack', attacker: 'left', target: 'right', critical: true, damage: 0, hpLost: 0, ko: false });
    expect(lastHit().skill?.id).toBe('crimson_cross');
    expect(callout()?.textContent).toContain('Hồng liên thập tự trảm');
    expect(tryButton('Hỏa trảm').disabled).toBe(true);
    fireEvent.click(tryButton('Hỏa trảm'));
    expect(stage.events).toHaveLength(1);

    act(() => stage.finishAnimation());
    expect(tryButton('Hỏa trảm').disabled).toBe(false);
    fireEvent.click(tryButton('Hỏa trảm'));
    expect(stage.events).toHaveLength(2);
    expect(lastHit()).toMatchObject({ critical: false, damage: 0 });
  });

  it('says so, and offers nothing to press, when the stage cannot start', async () => {
    stage.fail = true;
    renderApp({ path: '/fighters', clock });
    await screen.findByRole('heading', { name: 'Đấu sĩ & chiêu thức' });
    expect(await screen.findByText(/Cần sân đấu để thử chiêu/)).toBeTruthy();
    expect(tryButton('Hỏa trảm').disabled).toBe(true);
  });

  it('follows the player\'s own setting for how often the special move comes', async () => {
    renderApp({ path: '/fighters', clock, repository: withConfig({ damage: { specialEvery: 5 } }) });
    expect(await screen.findByText(/mỗi câu đúng thứ 5 liên tiếp \(thứ 5, 10, 15…\)/)).toBeTruthy();
    cleanup();
    renderApp({ path: '/fighters', clock, repository: withConfig({ damage: { specialEvery: 0, criticalChance: 0.2 } }) });
    expect(await screen.findByText('Dùng khi ra đòn chí mạng.')).toBeTruthy();
  });
});