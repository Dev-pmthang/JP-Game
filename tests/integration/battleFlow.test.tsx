// @vitest-environment jsdom
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAppStore } from '../../src/application/store/appStore';
import type { BattleEvent } from '../../src/core/battle/types';
import { RESULT_DELAY_MS } from '../../src/pages/battle/useBattle';
import { manualClock, questionsById, renderApp, resetApp, withConfig, type ManualClock } from './helpers/app';

// Phaser needs a real canvas, which jsdom does not provide. The stand-in below
// behaves like the real stage towards the page: it reports ready, records the
// events it is given, and lets the test say when an animation has finished.
const stage = vi.hoisted(() => ({
  events: [] as BattleEvent[],
  finishAnimation: (): void => undefined,
  fail: false,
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

const INTRO_MS = 1500;
const NEXT_QUESTION_MS = 1500;

let clock: ManualClock;

beforeEach(() => {
  resetApp();
  useAppStore.setState({ selection: { playerId: 'momo', opponentId: 'yuki' } });
  stage.events = [];
  stage.fail = false;
  clock = manualClock();
});
afterEach(cleanup);

const battleState = (): string | null => screen.getByTestId('battle').getAttribute('data-battle-state');
const hp = (who: 'player' | 'opponent'): number => Number(screen.getByTestId(`${who}-hp`).textContent?.split('/')[0]);
const currentQuestion = () => {
  const id = screen.getByTestId('question-text').getAttribute('data-question-id') ?? '';
  const question = questionsById.get(id);
  if (!question) throw new Error(`Question ${id} is not in the bundled pack`);
  return question;
};
const answerButton = (id: string): HTMLButtonElement => {
  const button = document.querySelector<HTMLButtonElement>(`button[data-answer-id="${id}"]`);
  if (!button) throw new Error(`No answer button ${id}`);
  return button;
};
const correctId = (): string => currentQuestion().correctAnswer ?? '';
const wrongId = (): string => ['A', 'B', 'C', 'D'].find((id) => id !== correctId()) ?? '';

/** Opens the arena and waits until the battle has started (the stage has reported in). */
async function mountBattle(options: Parameters<typeof renderApp>[0] = {}): Promise<void> {
  renderApp({ path: '/battle', clock, ...options });
  await waitFor(() => expect(battleState()).toBe('preparing'));
}

/** Opens the arena and waits for the first question. */
async function openBattle(options: Parameters<typeof renderApp>[0] = {}): Promise<void> {
  await mountBattle(options);
  clock.advance(INTRO_MS);
  await screen.findByTestId('question-text');
}

/** Answers, then lets the attack play out, leaving the feedback on screen. */
function answer(id: string): void {
  fireEvent.click(answerButton(id));
  act(() => stage.finishAnimation());
}

describe('starting a battle', () => {
  it('shows both fighters at full HP, then the first question with four answers', async () => {
    await mountBattle();

    expect(screen.getByText('Chuẩn bị…')).toBeTruthy();
    expect(screen.getByTestId('player-hp').textContent).toBe('1000 / 1000');
    // Yuki has an HP multiplier of 1.1.
    expect(screen.getByTestId('opponent-hp').textContent).toBe('1100 / 1100');
    expect(screen.getByTestId('battle-clock').textContent).toBe('3:00');

    clock.advance(INTRO_MS);
    expect(battleState()).toBe('questionActive');
    const buttons = within(screen.getByRole('group', { name: 'Các đáp án' })).getAllByRole('button') as HTMLButtonElement[];
    expect(buttons).toHaveLength(4);
    expect(buttons.every((button) => !button.disabled)).toBe(true);
    expect(buttons.map((button) => button.textContent?.[0])).toEqual(['A', 'B', 'C', 'D']);
    // Every answer of the question is offered exactly once, whatever the order.
    expect(buttons.map((button) => button.textContent?.slice(1)).sort()).toEqual(
      currentQuestion()
        .answers.map((item) => item.text)
        .sort(),
    );
    expect(screen.getByTestId('question-text').querySelector('[lang="ja"]')).toBeTruthy();
  });

  it('does not start until the stage is ready, and still starts if the stage fails', async () => {
    stage.fail = true;
    await openBattle();
    expect(battleState()).toBe('questionActive');
  });

  it('counts the question time and the battle time down while a question is active', async () => {
    await openBattle();
    expect(screen.getByTestId('question-seconds').textContent).toBe('15');
    // Mid-second values: the clocks on screen refresh every 80 ms, not every frame.
    clock.advance(4500);
    expect(screen.getByTestId('question-seconds').textContent).toBe('11');
    expect(screen.getByTestId('battle-clock').textContent).toBe('2:56');
  });
});

describe('answering', () => {
  it('a correct answer damages the opponent by the amount shown, and locks the answers', async () => {
    await openBattle();
    clock.advance(1000);
    const right = correctId();
    fireEvent.click(answerButton(right));

    expect(battleState()).toBe('attackAnimation');
    const feedback = screen.getByTestId('feedback');
    expect(feedback.getAttribute('data-outcome')).toBe('correct');
    expect(feedback.textContent).toContain('Chính xác!');
    // 1 second into a 15-second question: 143 damage, or 215 on a critical hit.
    const damage = 1100 - hp('opponent');
    expect([143, 215]).toContain(damage);
    expect(feedback.textContent).toContain(`Gây ${damage} sát thương`);
    expect(hp('player')).toBe(1000);

    // A second click, on any answer, changes nothing.
    for (const id of ['A', 'B', 'C', 'D']) {
      expect(answerButton(id).disabled).toBe(true);
      fireEvent.click(answerButton(id));
    }
    expect(1100 - hp('opponent')).toBe(damage);
    expect(stage.events.filter((event) => event.type === 'answerResolved')).toHaveLength(1);
  });

  it('a faster correct answer deals more damage, by the configured formula', async () => {
    // The same seed gives the same question and the same critical-hit roll in both battles.
    const damageAfter = async (thinkingMs: number): Promise<number> => {
      await openBattle();
      clock.advance(thinkingMs);
      fireEvent.click(answerButton(correctId()));
      const dealt = 1100 - hp('opponent');
      cleanup();
      return dealt;
    };
    const fast = await damageAfter(1000);
    const slow = await damageAfter(10_000);
    expect(fast).toBeGreaterThan(slow);
    // 50 + 100 × remaining ÷ 15 s, times 1.5 on a critical hit.
    expect([[143, 83], [215, 125]]).toContainEqual([fast, slow]);
  });

  it('a wrong answer costs the player HP and shows the correct answer with its explanation', async () => {
    await openBattle();
    const question = currentQuestion();
    answer(wrongId());

    const feedback = screen.getByTestId('feedback');
    expect(feedback.getAttribute('data-outcome')).toBe('incorrect');
    expect(feedback.textContent).toContain('Sai rồi!');
    expect(feedback.textContent).toContain('Bạn mất 30 máu');
    expect(hp('player')).toBe(970);
    expect(hp('opponent')).toBe(1100);

    const correct = question.answers.find((item) => item.id === question.correctAnswer);
    expect(feedback.textContent).toContain(`Đáp án đúng: `);
    expect(feedback.textContent).toContain(correct?.text ?? 'missing');
    const explanation = typeof question.explanation === 'object' ? question.explanation.vi : question.explanation;
    expect(explanation).toBeTruthy();
    expect(feedback.textContent).toContain(explanation ?? 'missing');
  });

  it('running out of time counts as a mistake, exactly once', async () => {
    await openBattle();
    clock.advance(15_000);

    expect(screen.getByTestId('feedback').getAttribute('data-outcome')).toBe('timeout');
    expect(screen.getByTestId('feedback').textContent).toContain('Hết giờ!');
    expect(hp('player')).toBe(970);
    clock.advance(600);
    expect(hp('player')).toBe(970);
    expect(stage.events.filter((event) => event.type === 'answerResolved')).toHaveLength(1);
  });

  it('moves to the next question on Continue, or by itself after the feedback time', async () => {
    await openBattle();
    const first = currentQuestion().id;
    answer(correctId());
    expect(battleState()).toBe('feedback');
    fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục' }));
    expect(battleState()).toBe('questionActive');
    const second = currentQuestion().id;
    expect(second).not.toBe(first);
    expect(screen.queryByTestId('feedback')).toBeNull();
    expect(screen.getByText('Câu 2')).toBeTruthy();

    answer(correctId());
    clock.advance(NEXT_QUESTION_MS);
    expect(battleState()).toBe('questionActive');
    expect(currentQuestion().id).not.toBe(second);
  });

  it('builds a combo on consecutive correct answers and loses it on a mistake', async () => {
    await openBattle();
    answer(correctId());
    fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục' }));
    answer(correctId());
    expect(screen.getByTestId('combo').textContent).toBe('Combo ×2');
    expect(screen.getByTestId('combo').getAttribute('aria-hidden')).toBe('false');
    expect(screen.getByTestId('feedback').textContent).toContain('Combo ×2');

    fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục' }));
    answer(wrongId());
    expect(screen.getByTestId('combo').getAttribute('aria-hidden')).toBe('true');
  });

  it('never leaves keyboard focus on a locked answer, so Enter cannot answer the next question', async () => {
    await openBattle();
    const clicked = answerButton(correctId());
    clicked.focus();
    fireEvent.click(clicked);
    expect(document.activeElement).not.toBe(clicked);

    act(() => stage.finishAnimation());
    expect(document.activeElement?.textContent).toBe('Tiếp tục');

    // The feedback time runs out by itself; the new question's buttons are new and unfocused.
    clock.advance(NEXT_QUESTION_MS);
    expect(battleState()).toBe('questionActive');
    expect(document.activeElement).toBe(document.body);
    fireEvent.keyDown(window, { key: 'Enter' });
    expect(screen.queryByTestId('feedback')).toBeNull();
  });

  it('accepts number and letter keys for answers and Enter to continue', async () => {
    await openBattle();
    const position = ['A', 'B', 'C', 'D'].findIndex(
      (label) => answerButton(correctId()).textContent?.startsWith(label),
    );
    fireEvent.keyDown(window, { key: String(position + 1) });
    expect(screen.getByTestId('feedback').getAttribute('data-outcome')).toBe('correct');

    act(() => stage.finishAnimation());
    fireEvent.keyDown(window, { key: 'Enter' });
    expect(battleState()).toBe('questionActive');

    const label = answerButton(wrongId()).textContent?.[0] ?? '';
    fireEvent.keyDown(window, { key: label.toLowerCase() });
    expect(screen.getByTestId('feedback').getAttribute('data-outcome')).toBe('incorrect');
  });
});

describe('the stage', () => {
  it('receives the result of each answer and can end the animation early', async () => {
    await openBattle();
    fireEvent.click(answerButton(correctId()));
    const resolved = stage.events.find((event) => event.type === 'answerResolved');
    expect(resolved?.type === 'answerResolved' && resolved.resolution.hit.kind).toBe('attack');
    expect(resolved?.type === 'answerResolved' && resolved.resolution.hit.attacker).toBe('left');

    expect(battleState()).toBe('attackAnimation');
    act(() => stage.finishAnimation());
    expect(battleState()).toBe('feedback');
  });

  it('the HP on screen is already final when the animation starts', async () => {
    await openBattle();
    fireEvent.click(answerButton(correctId()));
    const duringAnimation = hp('opponent');
    act(() => stage.finishAnimation());
    expect(hp('opponent')).toBe(duringAnimation);
  });
});

describe('pausing', () => {
  it('freezes both clocks, hides the question, and resumes where it left off', async () => {
    await openBattle();
    clock.advance(3500);
    fireEvent.click(screen.getByRole('button', { name: 'Tạm dừng' }));

    expect(battleState()).toBe('paused');
    expect(screen.getByRole('dialog', { name: 'Đã tạm dừng' })).toBeTruthy();
    expect(screen.queryByTestId('question-text')).toBeNull();
    expect(document.activeElement?.textContent).toBe('Chơi tiếp');

    clock.advance(60_000);
    expect(screen.getByTestId('battle-clock').textContent).toBe('2:57');
    expect(hp('player')).toBe(1000);

    fireEvent.click(screen.getByRole('button', { name: 'Chơi tiếp' }));
    expect(battleState()).toBe('questionActive');
    expect(screen.getByTestId('question-seconds').textContent).toBe('12');
  });

  it('toggles with Escape, and keys do not answer while paused', async () => {
    await openBattle();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(battleState()).toBe('paused');
    fireEvent.keyDown(window, { key: '1' });
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(battleState()).toBe('questionActive');
    expect(screen.queryByTestId('feedback')).toBeNull();
  });

  it('pauses when the browser tab is hidden', async () => {
    await openBattle();
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    act(() => void document.dispatchEvent(new Event('visibilitychange')));
    expect(battleState()).toBe('paused');
    hidden.mockRestore();
  });

  it('quitting abandons the battle without a result', async () => {
    await openBattle();
    fireEvent.click(screen.getByRole('button', { name: 'Tạm dừng' }));
    fireEvent.click(screen.getByRole('button', { name: 'Bỏ trận' }));
    expect(await screen.findByRole('heading', { name: 'Chọn đấu sĩ' })).toBeTruthy();
    expect(useAppStore.getState().lastBattle).toBeNull();
    expect(stage.events.some((event) => event.type === 'battleEnded' && event.result.reason === 'cancelled')).toBe(true);
  });
});

describe('ending a battle', () => {
  /** Answers every question the same way until the battle is over. */
  function playUntilOver(pick: () => string): number {
    let rounds = 0;
    while (!['victory', 'defeat', 'draw'].includes(battleState() ?? '')) {
      if (++rounds > 60) throw new Error('The battle did not end');
      answer(pick());
      if (battleState() === 'feedback') fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục' }));
    }
    return rounds;
  }

  it('victory by knockout leads to the results screen with matching figures', async () => {
    await openBattle();
    const rounds = playUntilOver(correctId);

    expect(battleState()).toBe('victory');
    expect(hp('opponent')).toBe(0);
    expect(screen.getByTestId('ending').textContent).toBe('Chiến thắng!');
    expect(stage.events.filter((event) => event.type === 'battleEnded')).toHaveLength(1);

    // The ending stays on the stage for a moment before the results.
    clock.advance(RESULT_DELAY_MS - 100);
    expect(screen.queryByTestId('result-headline')).toBeNull();
    clock.advance(100);

    expect((await screen.findByTestId('result-headline')).textContent).toBe('Chiến thắng!');
    expect(screen.getByTestId('result-reason').textContent).toBe('Hạ gục đối thủ');
    const stats = screen.getByTestId('result-stats').textContent ?? '';
    expect(stats).toContain(`Số câu đã trả lời${rounds}`);
    expect(stats).toContain(`Đúng${rounds}`);
    expect(stats).toContain('Độ chính xác100%');
    expect(stats).toContain(`Combo cao nhất${rounds}`);
    expect(stats).toContain('Sát thương gây ra1100');
    expect(stats).toContain('Máu đã mất0');
    expect(screen.getByText('Không sai câu nào. Tuyệt vời!')).toBeTruthy();
  });

  it('defeat by knockout, with the missed questions available for review', async () => {
    await openBattle({ repository: withConfig({ battle: { playerHP: 60 } }) });
    const missedIds: string[] = [];
    const rounds = playUntilOver(() => {
      missedIds.push(currentQuestion().id);
      return wrongId();
    });
    expect(rounds).toBe(2);
    expect(battleState()).toBe('defeat');
    expect(hp('player')).toBe(0);

    clock.advance(RESULT_DELAY_MS);
    expect((await screen.findByTestId('result-headline')).textContent).toBe('Thất bại');
    expect(screen.getByTestId('result-reason').textContent).toBe('Bạn đã bị hạ gục');

    const review = screen.getByRole('button', { name: 'Xem lại 2 câu sai' });
    expect(review.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(review);
    const items = screen.getAllByRole('listitem');
    expect(items.map((item) => item.getAttribute('data-question-id'))).toEqual(missedIds);
    const first = questionsById.get(missedIds[0] ?? '');
    const correct = first?.answers.find((item) => item.id === first.correctAnswer);
    expect(items[0]?.textContent).toContain(`Đáp án đúng: ${correct?.id}. ${correct?.text}`);
    expect(items[0]?.textContent).toContain('Bạn chọn: ');
  });

  it('a battle that runs out of time with equal HP shares is a draw', async () => {
    await openBattle({ repository: withConfig({ battle: { duration: 10 } }) });
    clock.advance(10_000);
    expect(battleState()).toBe('draw');
    expect(screen.getByTestId('battle-clock').textContent).toBe('0:00');

    clock.advance(RESULT_DELAY_MS);
    expect((await screen.findByTestId('result-headline')).textContent).toBe('Hòa');
    expect(screen.getByTestId('result-reason').textContent).toBe('Hết thời gian trận đấu');
    expect(screen.getByTestId('result-stats').textContent).toContain('Thời gian trả lời trung bìnhChưa có');
  });

  it('a timeout is listed in the review as unanswered', async () => {
    await openBattle({ repository: withConfig({ battle: { playerHP: 30 } }) });
    clock.advance(15_000);
    act(() => stage.finishAnimation());
    clock.advance(RESULT_DELAY_MS);
    await screen.findByTestId('result-headline');
    fireEvent.click(screen.getByRole('button', { name: 'Xem lại 1 câu sai' }));
    expect(screen.getByRole('listitem').textContent).toContain('Bạn chọn: Không trả lời');
  });

  it('a rematch starts a fresh battle', async () => {
    await openBattle({ repository: withConfig({ battle: { playerHP: 30 } }) });
    answer(wrongId());
    clock.advance(RESULT_DELAY_MS);
    fireEvent.click(await screen.findByRole('link', { name: 'Đấu lại' }));

    await waitFor(() => expect(battleState()).toBe('preparing'));
    expect(screen.getByTestId('player-hp').textContent).toBe('30 / 30');
    clock.advance(INTRO_MS);
    expect(battleState()).toBe('questionActive');
    expect(screen.getByText('Câu 1')).toBeTruthy();
  });
});

describe('results screen', () => {
  it('explains itself when there is no finished battle', async () => {
    renderApp({ path: '/result' });
    expect(await screen.findByText('Chưa có kết quả')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Đến màn chọn đấu sĩ' }).getAttribute('href')).toBe('/select');
  });
});

describe('language and furigana', () => {
  it('switching to English changes the interface but not the Japanese', async () => {
    await openBattle();
    const before = screen.getByTestId('question-text').textContent;
    fireEvent.click(screen.getByRole('button', { name: 'English' }));
    expect(screen.getByRole('button', { name: 'Pause' })).toBeTruthy();
    expect(screen.getByRole('group', { name: 'Answers' })).toBeTruthy();
    expect(screen.getByTestId('question-text').textContent).toBe(before);

    answer(wrongId());
    expect(screen.getByTestId('feedback').textContent).toContain('Wrong!');
    expect(screen.getByTestId('feedback').textContent).toContain('You lost 30 HP');
  });

  it('the furigana switch hides the readings and is remembered', async () => {
    await openBattle();
    const question = currentQuestion();
    const text = screen.getByTestId('question-text');
    expect(text.querySelectorAll('rt').length > 0).toBe(question.furigana.includes('['));

    fireEvent.click(screen.getByRole('checkbox', { name: 'Hiện furigana' }));
    expect(text.querySelectorAll('rt')).toHaveLength(0);
    // The blank to fill in is drawn as a gap, not as text.
    expect(text.textContent).toBe(question.question.replace(/_{2,}/g, ''));
    expect(localStorage.getItem('jqb.preferences')).toContain('"showFurigana":false');
  });
});
