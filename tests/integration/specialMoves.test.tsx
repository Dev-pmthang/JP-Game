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
  /** How many times a stage has been set up. */
}));

vi.mock('../../src/game/BattleStage', async () => {
  const { useEffect } = await import('react');
  return {
    BattleStage: (props: {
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
  useAppStore.setState({ selection: { playerId: 'momo', opponentId: 'yuki' } });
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
const litPips = (testId: string): number => screen.getByTestId(testId).querySelectorAll('[data-lit="true"]').length;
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

describe('moves in a battle', () => {
  it('names each move as it is used and fills the meters towards the skill and the ultimate', async () => {
    // Enough HP that the fifth blow does not end the battle: a knockout would be named as the finisher instead.
    await openBattle({ repository: withConfig({ battle: { enemyHP: 5000 } }) });
    expect(meter()).toBe(0);
    expect(screen.getByTestId('special-meter').getAttribute('aria-valuemax')).toBe('3');
    expect(screen.getByTestId('ultimate-meter').getAttribute('aria-valuemax')).toBe('5');
    expect(callout()).toBeNull();

    answer(true);
    expect(meter()).toBe(1);
    expect(litPips('special-meter')).toBe(1);
    expect(callout()?.textContent).toContain('Trảm');
    expect(callout()?.getAttribute('data-tier')).toBe('normal');
    expect(callout()?.textContent).not.toContain('Kỹ năng!');
    expect(lastHit().critical).toBe(false);

    answer(true);
    expect(meter()).toBe(2);

    answer(true);
    expect(meter()).toBe(3);
    expect(litPips('special-meter')).toBe(3);
    expect(callout()?.textContent).toContain('Kỹ năng!');
    expect(callout()?.textContent).toContain('Bão Hoa');
    // The Japanese name is shown without its reading marks.
    expect(callout()?.querySelector('[lang="ja"]')?.textContent).toBe('花嵐');
    expect(callout()?.getAttribute('data-tier')).toBe('special');
    expect(lastHit()).toMatchObject({ critical: true, combo: 3, attacker: 'left' });
    expect(lastHit().skill?.id).toBe('hana_arashi');

    // The fourth answer starts on the next skill and is one short of the ultimate.
    answer(true);
    expect(meter()).toBe(1);
    expect(litPips('ultimate-meter')).toBe(4);
    expect(lastHit().skill?.id).toBe('zan');

    answer(true);
    expect(litPips('ultimate-meter')).toBe(5);
    expect(callout()?.textContent).toContain('Ulti!');
    expect(callout()?.textContent).toContain('Anh Đào Mãn Khai');
    expect(callout()?.getAttribute('data-tier')).toBe('ultimate');
    expect(lastHit()).toMatchObject({ critical: true, combo: 5 });
    expect(lastHit().skill?.id).toBe('ouka_mankai');
  });

  it('empties the meters on a wrong answer and does not announce the opponent\'s penalty blow as a move', async () => {
    await openBattle();
    answer(true);
    answer(true);
    expect(meter()).toBe(2);

    answer(false);
    expect(meter()).toBe(0);
    expect(litPips('ultimate-meter')).toBe(0);
    expect(lastHit().kind).toBe('penalty');
    // The opponent strikes back with their ordinary move.
    expect(lastHit().skill?.id).toBe('hoshi');
    expect(callout()).toBeNull();
  });

  it('announces the blow that knocks the opponent out as the finisher', async () => {
    await openBattle({ repository: withConfig({ battle: { enemyHP: 60 } }) });
    fireEvent.click(answerButton(correctId()));
    expect(lastHit()).toMatchObject({ kind: 'attack', ko: true, targetHp: 0 });
    expect(lastHit().skill).toMatchObject({ id: 'issen', trigger: 'finisher' });
    expect(callout()?.getAttribute('data-tier')).toBe('finisher');
    expect(callout()?.textContent).toContain('Kết liễu!');
    expect(callout()?.textContent).toContain('Nhất Thiểm');
  });

  it('announces the opponent\'s finisher too, when a mistake costs the player the battle', async () => {
    await openBattle({ repository: withConfig({ battle: { playerHP: 20 } }) });
    fireEvent.click(answerButton(wrongId()));
    expect(lastHit()).toMatchObject({ kind: 'penalty', attacker: 'right', ko: true });
    expect(lastHit().skill?.id).toBe('getsuraku');
    expect(callout()?.textContent).toContain('Nguyệt Lạc');
  });

  it('takes the name of the move away again after a moment', async () => {
    await openBattle();
    answer(true);
    expect(callout()).not.toBeNull();
    await waitFor(() => expect(callout()).toBeNull(), { timeout: CALLOUT_MS + 1500 });
  });

  it('shows no meters when skills and ultimates are switched off', async () => {
    await openBattle({ repository: withConfig({ damage: { specialEvery: 0, ultimateEvery: 0 } }) });
    expect(screen.queryByTestId('special-meter')).toBeNull();
    expect(screen.queryByTestId('ultimate-meter')).toBeNull();
    for (let index = 0; index < 5; index += 1) answer(true);
    expect(lastHit().critical).toBe(false);
    expect(lastHit().skill?.id).toBe('zan');
  });

  it('moves on at once after an answer when the stage has failed', async () => {
    stage.fail = true;
    await openBattle();
    fireEvent.click(answerButton(correctId()));
    await waitFor(() => expect(screen.getByTestId('battle').getAttribute('data-battle-state')).toBe('feedback'));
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

  it('lists the moves of the chosen fighter by kind and says when each is used', async () => {
    await openFighters();
    const fighters = within(screen.getByRole('radiogroup', { name: 'Chọn đấu sĩ để xem' })).getAllByRole('radio');
    expect(fighters).toHaveLength(22);
    expect(fighters.map((radio) => radio.getAttribute('aria-checked')).filter((checked) => checked === 'true')).toEqual(['true']);
    expect(fighters[0]?.getAttribute('aria-checked')).toBe('true');
    // Each fighter is shown by their own picture.
    expect(fighters[0]?.querySelector('img')?.getAttribute('src')).toBe('characters/momo/portrait.png');

    const moves = within(screen.getByRole('region', { name: 'Chiêu thức của Momo' })).getAllByRole('listitem');
    expect(moves.map((item) => item.getAttribute('data-tier'))).toEqual(['normal', 'special', 'ultimate', 'finisher']);
    // The row of moves only names each move; what it does is told in the fighter's own panel.
    expect(moves.map((item) => item.textContent)).toEqual(['TrảmĐánh thường', 'Bão HoaKỹ năng', 'Anh Đào Mãn KhaiUlti', 'Nhất ThiểmKết liễu']);
    const told = [...screen.getByRole('region', { name: 'Thuộc tính của Momo' }).querySelectorAll('dl > div')].map((entry) => entry.textContent ?? '');
    expect(told).toHaveLength(4);
    expect(told[0]).toContain('Trảm');
    expect(told[0]).toContain('Đánh thường');
    expect(told[0]).toContain('Dùng mỗi khi bạn trả lời đúng.');
    expect(told[1]).toContain('Bão Hoa');
    expect(told[1]).toContain('Sức mạnh ×1.15');
    expect(told[1]).toContain('mỗi câu đúng thứ 3 liên tiếp (thứ 3, 6, 9…)');
    expect(told[2]).toContain('Anh Đào Mãn Khai');
    expect(told[2]).toContain('Ulti');
    expect(told[2]).toContain('Sức mạnh ×1.4');
    expect(told[2]).toContain('mỗi câu đúng thứ 5 liên tiếp (thứ 5, 10, 15…)');
    // The finisher only names the knockout blow, so it shows no strength of its own.
    expect(told[3]).toContain('Nhất Thiểm');
    expect(told[3]).toContain('Kết liễu');
    expect(told[3]).toContain('đòn hạ gục đối thủ');
    expect(told[3]).not.toContain('Sức mạnh');

    fireEvent.click(fighters[1] as HTMLElement);
    const other = within(await screen.findByRole('region', { name: 'Chiêu thức của Yuki' })).getAllByRole('listitem');
    expect(other.map((item) => item.querySelector('span')?.textContent)).toEqual([
      'Tinh Đạn',
      'Mưa Sao',
      'Nguyệt Thực',
      'Nguyệt Lạc',
    ]);
  });

  it('plays a move on the stage without any damage, and waits for it to finish before the next', async () => {
    await openFighters();
    fireEvent.click(tryButton('Anh Đào Mãn Khai'));

    expect(lastHit()).toMatchObject({ kind: 'attack', attacker: 'left', target: 'right', critical: true, damage: 0, hpLost: 0, ko: false });
    expect(lastHit().skill).toMatchObject({ id: 'ouka_mankai', trigger: 'ultimate' });
    expect(callout()?.textContent).toContain('Anh Đào Mãn Khai');
    expect(tryButton('Trảm').disabled).toBe(true);
    fireEvent.click(tryButton('Trảm'));
    expect(stage.events).toHaveLength(1);

    act(() => stage.finishAnimation());
    expect(tryButton('Trảm').disabled).toBe(false);
    fireEvent.click(tryButton('Trảm'));
    expect(stage.events).toHaveLength(2);
    expect(lastHit()).toMatchObject({ critical: false, damage: 0 });
  });

  it('shows a stage fighter by its own pictures, and its moves with their paintings', async () => {
    await openFighters();
    const hana = within(screen.getByRole('radiogroup', { name: 'Chọn đấu sĩ để xem' })).getByRole('radio', { name: /Hana/ });
    expect(hana.querySelector('img')?.getAttribute('src')).toBe('characters/hana/portrait.webp');
    // Fighters are listed under the place they come from.
    expect(screen.getByText('Vườn Anh Đào')).toBeTruthy();
    fireEvent.click(hana);
    const moves = within(await screen.findByRole('region', { name: 'Chiêu thức của Hana' })).getAllByRole('listitem');
    expect(moves.map((item) => item.querySelector('span')?.textContent)).toEqual(['Phiến Gió', 'Song Phiến', 'Vũ Hoa', 'Thiên Bản Anh']);

    // An ordinary blow has no painting.
    fireEvent.click(tryButton('Phiến Gió'));
    expect(callout()?.textContent).toContain('Phiến Gió');
    expect(screen.queryByTestId('move-glimpse')).toBeNull();
    expect(screen.queryByTestId('move-painting')).toBeNull();
    act(() => stage.finishAnimation());

    // The skill is announced beside a painting of it.
    fireEvent.click(tryButton('Song Phiến'));
    expect(screen.getByTestId('move-glimpse').getAttribute('src')).toBe('characters/hana/skill.webp');
    expect(screen.queryByTestId('move-painting')).toBeNull();
    act(() => stage.finishAnimation());

    // The ultimate's painting fills the arena, centred on the fighter, and is hidden from screen readers.
    fireEvent.click(tryButton('Vũ Hoa'));
    const painting = screen.getByTestId('move-painting');
    expect(painting.getAttribute('aria-hidden')).toBe('true');
    expect(painting.getAttribute('data-side')).toBe('left');
    expect((painting.firstElementChild as HTMLElement).style.backgroundImage).toContain('characters/hana/ultimate.webp');
    expect((painting.firstElementChild as HTMLElement).style.backgroundPositionX).toBe('20%');
    expect(screen.queryByTestId('move-glimpse')).toBeNull();
    act(() => stage.finishAnimation());

    fireEvent.click(tryButton('Thiên Bản Anh'));
    expect(screen.getByTestId('move-painting')).toBeTruthy();
    expect(lastHit().skill).toMatchObject({ id: 'hana_finisher', trigger: 'finisher' });
  });

  it('shows no painting for a fighter that has none', async () => {
    await openFighters();
    fireEvent.click(tryButton('Anh Đào Mãn Khai'));
    expect(callout()?.textContent).toContain('Anh Đào Mãn Khai');
    expect(screen.queryByTestId('move-painting')).toBeNull();
  });

  it('plays the finisher as a knockout for the stage to show, still without damage', async () => {
    await openFighters();
    fireEvent.click(tryButton('Nhất Thiểm'));
    expect(lastHit()).toMatchObject({ attacker: 'left', target: 'right', critical: false, damage: 0, hpLost: 0, ko: true });
    expect(lastHit().skill).toMatchObject({ id: 'issen', trigger: 'finisher' });
    expect(callout()?.getAttribute('data-tier')).toBe('finisher');
    expect(callout()?.textContent).toContain('Kết liễu!');
  });

  it('says so, and offers nothing to press, when the stage cannot start', async () => {
    stage.fail = true;
    renderApp({ path: '/fighters', clock });
    await screen.findByRole('heading', { name: 'Đấu sĩ & chiêu thức' });
    expect(await screen.findByText(/Cần sân đấu để thử chiêu/)).toBeTruthy();
    expect(tryButton('Trảm').disabled).toBe(true);
  });

  it('follows the player\'s own settings for how often skills and ultimates come', async () => {
    renderApp({ path: '/fighters', clock, repository: withConfig({ damage: { specialEvery: 4, ultimateEvery: 7 } }) });
    expect(await screen.findByText(/mỗi câu đúng thứ 4 liên tiếp \(thứ 4, 8, 12…\)/)).toBeTruthy();
    expect(screen.getByText(/mỗi câu đúng thứ 7 liên tiếp \(thứ 7, 14, 21…\)/)).toBeTruthy();
    cleanup();
    renderApp({ path: '/fighters', clock, repository: withConfig({ damage: { specialEvery: 0, ultimateEvery: 0, criticalChance: 0.2 } }) });
    expect(await screen.findByText('Dùng khi ra đòn chí mạng.')).toBeTruthy();
    expect(screen.getByText('Đang tắt trong Cài đặt.')).toBeTruthy();
  });
});
