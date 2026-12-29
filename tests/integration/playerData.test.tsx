// @vitest-environment jsdom
import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AppStorage } from '../../src/application/ports/Storage';
import { serializeConfig } from '../../src/application/services/configFile';
import { useAppStore } from '../../src/application/store/appStore';
import { downloadText } from '../../src/components/common/download';
import { createMemoryStorage } from '../../src/infrastructure/storage/memoryStorage';
import { RESULT_DELAY_MS } from '../../src/pages/battle/useBattle';
import { PRACTICE_LENGTH } from '../../src/pages/PracticePage';
import { makeConfig } from '../unit/helpers/battleFixture';
import { manualClock, questionsById, renderApp, resetApp, workingStorage, type ManualClock } from './helpers/app';

// The stage needs a real browser. Here it only reports that it is ready, and
// lets the test say when the animation of a blow has finished.
const stage = vi.hoisted(() => ({ finishAnimation: (): void => undefined }));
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
        props.onStatusChange?.('ready', { handleEvent: () => undefined, destroy: () => undefined });
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, []);
      return <div role="img" aria-label={props.label} />;
    },
  };
});

// A real download would make jsdom try to navigate.
vi.mock('../../src/components/common/download', () => ({ downloadText: vi.fn() }));

const AT = '2026-12-29T10:00:00.000Z';
let clock: ManualClock;
let storage: AppStorage;

beforeEach(() => {
  resetApp();
  clock = manualClock();
  storage = workingStorage();
  vi.mocked(downloadText).mockClear();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const open = (path: string) => renderApp({ path, clock, storage });
const field = (name: RegExp | string): HTMLInputElement => screen.getByLabelText(name) as HTMLInputElement;
const type = (name: RegExp | string, value: string): void => void fireEvent.change(field(name), { target: { value } });
const status = (): string => screen.getByTestId('settings-status').textContent ?? '';

const currentQuestion = () => {
  const id = screen.getByTestId('question-text').getAttribute('data-question-id') ?? '';
  const question = questionsById.get(id);
  if (!question) throw new Error(`Question ${id} is not in the bundled pack`);
  return question;
};
const clickAnswer = (correctly: boolean): string => {
  const question = currentQuestion();
  const id = correctly ? question.correctAnswer : ['A', 'B', 'C', 'D'].find((candidate) => candidate !== question.correctAnswer);
  const button = document.querySelector<HTMLButtonElement>(`button[data-answer-id="${id}"]`);
  if (!button) throw new Error(`No answer button ${id}`);
  fireEvent.click(button);
  return question.id;
};

/** Plays a battle that is lost on the first wrong answer, through to the results screen. */
async function loseABattle(): Promise<string> {
  useAppStore.setState({ selection: { playerId: 'momo', opponentId: 'yuki' } });
  open('/battle');
  await waitFor(() => expect(screen.getByTestId('battle').getAttribute('data-battle-state')).toBe('preparing'));
  clock.advance(1500);
  const missed = clickAnswer(false);
  act(() => stage.finishAnimation());
  clock.advance(RESULT_DELAY_MS);
  await screen.findByTestId('result-headline');
  return missed;
}

describe('main menu', () => {
  it('offers every screen that exists', async () => {
    open('/');
    await screen.findByRole('link', { name: 'Bắt đầu trận đấu' });
    expect(screen.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual([
      '/select', '/versus', '/fighters', '/practice', '/review', '/progress', '/packs', '/settings', '/about',
    ]);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('warns when the browser will not keep data', async () => {
    storage = createMemoryStorage();
    open('/');
    expect((await screen.findByRole('alert')).textContent).toContain('Trình duyệt không cho phép lưu dữ liệu');
  });
});

describe('settings', () => {
  it('shows the defaults and says where data is kept', async () => {
    open('/settings');
    expect((await screen.findByText(/Dữ liệu chỉ được lưu trong trình duyệt này/)).textContent).toContain('Không có gì được gửi lên máy chủ');
    expect(field(/^Máu của bạn/).value).toBe('1000');
    expect(field(/^Thời gian mỗi câu/).value).toBe('15');
    expect(field(/^Tỉ lệ chí mạng/).value).toBe('0');
    expect(field(/^Kỹ năng sau mỗi/).value).toBe('3');
    expect(field(/^Ulti sau mỗi/).value).toBe('5');
    expect((screen.getByLabelText('Độ khó') as HTMLSelectElement).value).toBe('normal');
    expect(status()).toBe('Đang dùng cài đặt mặc định.');
  });

  it('saves a change, marks it custom, and keeps settings the screen does not show', async () => {
    open('/settings');
    await screen.findByLabelText(/^Máu của bạn/);
    type(/^Máu của bạn/, '500');
    expect(status()).toBe('Có thay đổi chưa lưu.');
    expect((screen.getByLabelText('Độ khó') as HTMLSelectElement).value).toBe('custom');

    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }));
    await waitFor(() => expect(status()).toBe('Đã lưu cài đặt.'));
    const saved = await storage.settings.load();
    expect(saved).toEqual(makeConfig({ difficulty: 'custom', battle: { playerHP: 500 } }));
  });

  it('refuses invalid values, names them, and saves nothing', async () => {
    open('/settings');
    await screen.findByLabelText(/^Máu của bạn/);
    type(/^Máu của bạn/, '0');
    type(/^Thời gian mỗi câu/, '');
    type(/^Tỉ lệ chí mạng/, '3');
    type(/^Sát thương tối thiểu/, '500');
    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }));

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Chưa lưu được vì có giá trị không hợp lệ');
    const problems = within(alert).getAllByRole('listitem').map((item) => item.textContent ?? '');
    for (const path of ['battle.playerHP', 'battle.questionTimeout', 'damage.criticalChance', 'damage.minDamage']) {
      expect(problems.some((problem) => problem.startsWith(`${path}: `))).toBe(true);
    }
    expect(await storage.settings.load()).toBeNull();
    // What was typed is still there to be corrected.
    expect(field(/^Máu của bạn/).value).toBe('0');
  });

  it('applies a difficulty preset to the form', async () => {
    open('/settings');
    fireEvent.change(await screen.findByLabelText('Độ khó'), { target: { value: 'hard' } });
    expect(field(/^Thời gian mỗi câu/).value).toBe('10');
    expect(field(/^Máu của đối thủ/).value).toBe('1250');
    expect(field(/^Máu mất khi trả lời sai/).value).toBe('45');

    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }));
    await waitFor(() => expect(status()).toBe('Đã lưu cài đặt.'));
    expect((await storage.settings.load())?.difficulty).toBe('hard');
  });

  it('restores the defaults and forgets the saved settings', async () => {
    await storage.settings.save(makeConfig({ difficulty: 'custom', battle: { playerHP: 500 } }));
    open('/settings');
    await screen.findByLabelText(/^Máu của bạn/);
    expect(field(/^Máu của bạn/).value).toBe('500');
    expect(status()).toBe('Đang dùng cài đặt của bạn.');

    fireEvent.click(screen.getByRole('button', { name: 'Về mặc định' }));
    await waitFor(() => expect(status()).toBe('Đã trở về cài đặt mặc định.'));
    expect(field(/^Máu của bạn/).value).toBe('1000');
    expect(await storage.settings.load()).toBeNull();
  });

  it('reports a failure to save instead of pretending', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    storage.settings.save = () => Promise.reject(new Error('QuotaExceededError'));
    open('/settings');
    await screen.findByLabelText(/^Máu của bạn/);
    type(/^Máu của bạn/, '500');
    fireEvent.click(screen.getByRole('button', { name: 'Lưu' }));
    expect((await screen.findByRole('alert')).textContent).toContain('Không lưu được cài đặt vào trình duyệt.');
    expect(status()).toBe('Có thay đổi chưa lưu.');
    expect(log).toHaveBeenCalled();
  });

  describe('import and export', () => {
    const chooseFile = (text: string): void => {
      const input = screen.getByLabelText('Nhập tệp JSON') as HTMLInputElement;
      fireEvent.change(input, { target: { files: [new File([text], 'settings.json', { type: 'application/json' })] } });
    };

    it('exports the settings on screen as a file that imports back unchanged', async () => {
      open('/settings');
      await screen.findByLabelText(/^Máu của bạn/);
      type(/^Máu của đối thủ/, '640');
      fireEvent.click(screen.getByRole('button', { name: 'Xuất tệp JSON' }));

      expect(downloadText).toHaveBeenCalledTimes(1);
      const [filename, text] = vi.mocked(downloadText).mock.calls[0] ?? [];
      expect(filename).toBe('japanese-quiz-battle-settings.json');
      expect(text).toBe(serializeConfig(makeConfig({ difficulty: 'custom', battle: { enemyHP: 640 } })));
    });

    it('does not export invalid settings', async () => {
      open('/settings');
      await screen.findByLabelText(/^Máu của bạn/);
      type(/^Máu của bạn/, '-1');
      fireEvent.click(screen.getByRole('button', { name: 'Xuất tệp JSON' }));
      expect(downloadText).not.toHaveBeenCalled();
      expect((await screen.findByRole('alert')).textContent).toContain('battle.playerHP');
    });

    it('imports a valid file, saves it and shows it', async () => {
      open('/settings');
      await screen.findByLabelText(/^Máu của bạn/);
      chooseFile('{ "difficulty": "custom", "battle": { "playerHP": 321, "shuffleAnswers": false }, "learning": { "feedback": "none" } }');

      await waitFor(() => expect(status()).toBe('Đã nhập và lưu cài đặt.'));
      expect(field(/^Máu của bạn/).value).toBe('321');
      expect((screen.getByLabelText('Xáo trộn thứ tự đáp án') as HTMLInputElement).checked).toBe(false);
      expect((screen.getByLabelText('Giải thích đáp án') as HTMLSelectElement).value).toBe('none');
      expect((await storage.settings.load())?.battle.playerHP).toBe(321);
    });

    it.each([
      ['text that is not JSON', '{ "battle": ', 'Not valid JSON'],
      ['a value out of range', '{ "battle": { "playerHP": -10 } }', 'battle.playerHP'],
      ['a misspelled name', '{ "battle": { "playerHp": 10 } }', 'playerHp'],
      ['a different kind of file', '{ "schemaVersion": 1, "id": "pack", "questions": [] }', 'questions'],
    ])('rejects %s and leaves the settings alone', async (_name, text, expected) => {
      await storage.settings.save(makeConfig({ difficulty: 'custom', battle: { playerHP: 500 } }));
      open('/settings');
      await screen.findByLabelText(/^Máu của bạn/);
      chooseFile(text);

      const alert = await screen.findByRole('alert');
      expect(alert.textContent).toContain('Tệp không hợp lệ. Cài đặt hiện tại được giữ nguyên');
      expect(alert.textContent).toContain(expected);
      expect(field(/^Máu của bạn/).value).toBe('500');
      expect((await storage.settings.load())?.battle.playerHP).toBe(500);
    });
  });
});

describe('saved settings in a battle', () => {
  it('are used from the first moment, after a reload', async () => {
    await storage.settings.save(makeConfig({ difficulty: 'custom', battle: { playerHP: 500, enemyHP: 200, questionTimeout: 8, duration: 60 } }));
    useAppStore.setState({ selection: { playerId: 'momo', opponentId: 'yuki' } });
    open('/battle');
    await waitFor(() => expect(screen.getByTestId('battle').getAttribute('data-battle-state')).toBe('preparing'));

    expect(screen.getByTestId('player-hp').textContent).toBe('500 / 500');
    // Yuki's HP multiplier of 1.1 still applies on top.
    expect(screen.getByTestId('opponent-hp').textContent).toBe('220 / 220');
    expect(screen.getByTestId('battle-clock').textContent).toBe('1:00');
    clock.advance(1500);
    expect(screen.getByTestId('question-seconds').textContent).toBe('8');
  });

  it.each([
    ['immediate', true, true],
    ['afterBattle', false, true],
    ['none', false, false],
  ] as const)('feedback "%s": explanation during the battle %s, on the results screen %s', async (feedback, duringBattle, onResults) => {
    await storage.settings.save(makeConfig({ battle: { playerHP: 30 }, learning: { feedback } }));
    useAppStore.setState({ selection: { playerId: 'momo', opponentId: 'yuki' } });
    open('/battle');
    await waitFor(() => expect(screen.getByTestId('battle').getAttribute('data-battle-state')).toBe('preparing'));
    clock.advance(1500);
    clickAnswer(false);

    const panel = screen.getByTestId('feedback');
    expect(panel.textContent).toContain('Đáp án đúng');
    expect(panel.textContent?.includes('Giải thích:')).toBe(duringBattle);

    act(() => stage.finishAnimation());
  clock.advance(RESULT_DELAY_MS);
    fireEvent.click(await screen.findByRole('button', { name: 'Xem lại 1 câu sai' }));
    const item = screen.getByRole('listitem');
    expect(item.textContent).toContain('Đáp án đúng');
    expect(item.textContent?.includes('Giải thích:')).toBe(onResults);
  });
});

describe('progress', () => {
  it('a finished battle is recorded with its answers', async () => {
    await storage.settings.save(makeConfig({ battle: { playerHP: 30 } }));
    const missed = await loseABattle();

    await waitFor(async () => expect(await storage.progress.listBattles()).toHaveLength(1));
    const [record] = await storage.progress.listBattles();
    expect(record).toMatchObject({ playerId: 'momo', opponentId: 'yuki', outcome: 'defeat', reason: 'ko', questions: 1, correct: 0, incorrect: 1 });
    expect(Number.isNaN(Date.parse(record?.finishedAt ?? ''))).toBe(false);
    await waitFor(async () =>
      expect(await storage.progress.listQuestionProgress()).toMatchObject([{ questionId: missed, incorrect: 1, streak: 0 }]),
    );
  });

  it('an abandoned battle is not recorded', async () => {
    useAppStore.setState({ selection: { playerId: 'momo', opponentId: 'yuki' } });
    open('/battle');
    await waitFor(() => expect(screen.getByTestId('battle').getAttribute('data-battle-state')).toBe('preparing'));
    clock.advance(1500);
    clickAnswer(false);
    act(() => stage.finishAnimation());
    fireEvent.click(screen.getByRole('button', { name: 'Tạm dừng' }));
    fireEvent.click(screen.getByRole('button', { name: 'Bỏ trận' }));
    await screen.findByRole('heading', { name: 'Chọn đấu sĩ' });
    clock.advance(RESULT_DELAY_MS * 2);

    expect(await storage.progress.listBattles()).toEqual([]);
    expect(await storage.progress.listQuestionProgress()).toEqual([]);
  });

  it('a storage failure does not block the results, and is reported', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await storage.settings.save(makeConfig({ battle: { playerHP: 30 } }));
    storage.progress.saveBattle = () => Promise.reject(new Error('QuotaExceededError'));
    await loseABattle();

    expect(screen.getByTestId('result-headline').textContent).toBe('Thất bại');
    expect((await screen.findByRole('alert')).textContent).toContain('Không lưu được tiến độ vừa rồi');
    expect(log).toHaveBeenCalled();
  });

  it('shows totals and recent battles, newest first', async () => {
    const battle = { finishedAt: AT, playerId: 'momo', opponentId: 'yuki', reason: 'ko' as const, rounds: 8, playerHp: 500, playerMaxHp: 1000,
      opponentHp: 0, opponentMaxHp: 1100, questions: 8, correct: 6, incorrect: 1, timeouts: 1, averageResponseMs: 2000, maxCombo: 4,
      criticals: 0, damageDealt: 1100, damageTaken: 60 };
    await storage.progress.saveBattle({ ...battle, outcome: 'victory' });
    await storage.progress.saveBattle({ ...battle, outcome: 'defeat', playerId: 'yuki', opponentId: 'momo', questions: 2, correct: 0, incorrect: 2, timeouts: 0, maxCombo: 0 });
    await storage.progress.recordAnswers([{ questionId: 'N5_G01', outcome: 'incorrect' }], AT);
    open('/progress');

    const stats = (await screen.findByTestId('overall-stats')).textContent ?? '';
    expect(stats).toContain('Số trận2');
    expect(stats).toContain('Thắng1');
    expect(stats).toContain('Thua1');
    expect(stats).toContain('Hòa0');
    expect(stats).toContain('Câu đã trả lời10');
    expect(stats).toContain('Độ chính xác60%');
    expect(stats).toContain('Combo cao nhất4');

    const rows = within(screen.getByTestId('battle-history')).getAllByRole('listitem').map((row) => row.textContent ?? '');
    expect(rows).toHaveLength(2);
    expect(rows[0]).toContain('Thất bại');
    expect(rows[0]).toContain('Yuki đấu Momo');
    expect(rows[0]).toContain('0/2 câu đúng');
    expect(rows[1]).toContain('Chiến thắng!');
    expect(rows[1]).toContain('6/8 câu đúng');
    expect(screen.getByRole('link', { name: '1 câu cần ôn lại' }).getAttribute('href')).toBe('/review');
  });

  it('has an empty state, with nothing to delete', async () => {
    open('/progress');
    expect(await screen.findByText('Chưa có trận nào được ghi lại. Hãy đấu một trận!')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Xóa toàn bộ tiến độ' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('deletes progress only after a second, explicit confirmation', async () => {
    await storage.settings.save(makeConfig({ battle: { playerHP: 30 } }));
    await loseABattle();
    cleanup();
    open('/progress');

    fireEvent.click(await screen.findByRole('button', { name: 'Xóa toàn bộ tiến độ' }));
    fireEvent.click(screen.getByRole('button', { name: 'Hủy' }));
    expect(await storage.progress.listBattles()).toHaveLength(1);

    fireEvent.click(screen.getByRole('button', { name: 'Xóa toàn bộ tiến độ' }));
    fireEvent.click(screen.getByRole('button', { name: 'Xóa thật (không thể khôi phục)' }));
    expect(await screen.findByText('Đã xóa tiến độ.')).toBeTruthy();
    expect(await screen.findByText('Chưa có trận nào được ghi lại. Hãy đấu một trận!')).toBeTruthy();
    expect(await storage.progress.listBattles()).toEqual([]);
    expect(await storage.progress.listQuestionProgress()).toEqual([]);
    // Settings are not progress.
    expect(await storage.settings.load()).not.toBeNull();
  });

  it('offers a retry when stored data cannot be read', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const working = storage.progress.listBattles;
    storage.progress.listBattles = () => Promise.reject(new Error('read failed'));
    open('/progress');
    expect((await screen.findByRole('alert')).textContent).toContain('Không đọc được dữ liệu đã lưu.');

    storage.progress.listBattles = working;
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByTestId('overall-stats')).toBeTruthy();
    expect(log).toHaveBeenCalled();
  });
});

describe('review of mistakes', () => {
  it('lists missed questions with the answer and explanation, most-missed first', async () => {
    await storage.progress.recordAnswers(
      [
        { questionId: 'N5_G01', outcome: 'incorrect' },
        { questionId: 'N5_V01', outcome: 'timeout' },
        { questionId: 'N5_V01', outcome: 'incorrect' },
        { questionId: 'N5_K01', outcome: 'correct' },
        { questionId: 'REMOVED_QUESTION', outcome: 'incorrect' },
      ],
      AT,
    );
    open('/review');

    const items = await screen.findAllByRole('listitem');
    expect(items.map((item) => item.getAttribute('data-question-id'))).toEqual(['N5_V01', 'N5_G01']);
    const g01 = questionsById.get('N5_G01');
    const correct = g01?.answers.find((answer) => answer.id === g01.correctAnswer);
    expect(items[1]?.textContent).toContain(`Đáp án đúng: ${correct?.id}. ${correct?.text}`);
    expect(items[1]?.textContent).toContain('Giải thích:');
    expect(items[1]?.textContent).toContain('Sai 1 · Hết giờ 0 · Đúng 0');
    expect(items[0]?.textContent).toContain('Sai 1 · Hết giờ 1 · Đúng 0');
    expect(items[0]?.querySelector('[lang="ja"]')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Luyện tập các câu này' }).getAttribute('href')).toBe('/practice?source=review');
  });

  it('a question leaves the list after two correct answers in a row', async () => {
    await storage.progress.recordAnswers(
      [
        { questionId: 'N5_G01', outcome: 'incorrect' },
        { questionId: 'N5_G01', outcome: 'correct' },
        { questionId: 'N5_G02', outcome: 'incorrect' },
        { questionId: 'N5_G02', outcome: 'correct' },
        { questionId: 'N5_G02', outcome: 'correct' },
      ],
      AT,
    );
    open('/review');
    const items = await screen.findAllByRole('listitem');
    expect(items.map((item) => item.getAttribute('data-question-id'))).toEqual(['N5_G01']);
  });

  it('has an empty state', async () => {
    open('/review');
    expect(await screen.findByText('Không có câu nào cần ôn. Tuyệt vời!')).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Luyện tập các câu này' })).toBeNull();
  });
});

describe('practice', () => {
  it('runs a session without a timer, records every answer, and gives a score', async () => {
    open('/practice');
    await screen.findByTestId('question-text');
    expect(screen.queryByTestId('question-seconds')).toBeNull();
    expect(screen.getByTestId('practice-position').textContent).toBe(`Câu 1 / ${PRACTICE_LENGTH}`);

    const seen: string[] = [];
    for (let index = 0; index < PRACTICE_LENGTH; index++) {
      const correctly = index !== 0;
      seen.push(clickAnswer(correctly));
      const feedback = screen.getByTestId('feedback');
      expect(feedback.getAttribute('data-outcome')).toBe(correctly ? 'correct' : 'incorrect');
      expect(feedback.textContent?.includes('Đáp án đúng')).toBe(!correctly);
      // A second click on any answer changes nothing.
      expect([...document.querySelectorAll<HTMLButtonElement>('button[data-answer-id]')].every((button) => button.disabled)).toBe(true);
      fireEvent.click(screen.getByRole('button', { name: index + 1 === PRACTICE_LENGTH ? 'Xem kết quả' : 'Câu tiếp theo' }));
    }

    expect(new Set(seen).size).toBe(PRACTICE_LENGTH);
    expect(screen.getByTestId('practice-done').textContent).toContain(`Đúng ${PRACTICE_LENGTH - 1} / ${PRACTICE_LENGTH} câu`);

    await waitFor(async () => expect(await storage.progress.listQuestionProgress()).toHaveLength(PRACTICE_LENGTH));
    const progress = new Map((await storage.progress.listQuestionProgress()).map((item) => [item.questionId, item]));
    expect(progress.get(seen[0] ?? '')).toMatchObject({ incorrect: 1, correct: 0 });
    expect(progress.get(seen[1] ?? '')).toMatchObject({ incorrect: 0, correct: 1, streak: 1 });
    // Practice is not a battle.
    expect(await storage.progress.listBattles()).toEqual([]);
  });

  it('can practise only the questions to review, and practising clears them', async () => {
    await storage.progress.recordAnswers(
      [
        { questionId: 'N5_G01', outcome: 'incorrect' },
        { questionId: 'N5_K02', outcome: 'timeout' },
      ],
      AT,
    );
    open('/practice?source=review');
    await screen.findByTestId('question-text');
    expect(screen.getByRole('link', { name: 'Chỉ các câu cần ôn' }).getAttribute('aria-current')).toBe('page');

    for (const round of [1, 2]) {
      expect(screen.getByTestId('practice-position').textContent).toBe('Câu 1 / 2');
      const seen = [clickAnswer(true)];
      fireEvent.click(screen.getByRole('button', { name: 'Câu tiếp theo' }));
      seen.push(clickAnswer(true));
      fireEvent.click(screen.getByRole('button', { name: 'Xem kết quả' }));
      expect(seen.sort()).toEqual(['N5_G01', 'N5_K02']);
      expect(screen.getByTestId('practice-done').textContent).toContain('Đúng 2 / 2 câu');

      fireEvent.click(screen.getByRole('button', { name: 'Luyện tiếp' }));
      if (round === 1) await screen.findByTestId('question-text');
    }

    // Two correct answers in a row each: nothing is left to review.
    expect(await screen.findByText('Không có câu nào cần ôn. Tuyệt vời!')).toBeTruthy();
  });

  it('offers both sources, with the current one marked', async () => {
    open('/practice');
    await screen.findByTestId('question-text');
    expect(screen.getByRole('link', { name: 'Tất cả câu hỏi' }).getAttribute('aria-current')).toBe('page');
    expect(screen.getByRole('link', { name: 'Chỉ các câu cần ôn' }).getAttribute('href')).toBe('/practice?source=review');
  });
});
