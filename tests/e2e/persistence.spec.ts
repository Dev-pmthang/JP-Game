import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const pack = JSON.parse(readFileSync(resolve(import.meta.dirname, '../../public/question-packs/n5-starter.json'), 'utf8')) as {
  questions: { id: string; correctAnswer: string }[];
};
const correctAnswers = new Map(pack.questions.map((question) => [question.id, question.correctAnswer]));

function watchForProblems(page: Page): string[] {
  const problems: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error' || message.type() === 'warning') problems.push(`console ${message.type()}: ${message.text()}`);
  });
  page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));
  return problems;
}

/** Answers the question on screen and returns its id. Works in a battle and in practice. */
async function answerCurrent(page: Page, correctly: boolean): Promise<string> {
  const id = (await page.getByTestId('question-text').getAttribute('data-question-id')) ?? '';
  const correct = correctAnswers.get(id);
  expect(correct, `question ${id} is in the bundled pack`).toBeTruthy();
  const pick = correctly ? correct : ['A', 'B', 'C', 'D'].find((candidate) => candidate !== correct);
  await page.locator(`button[data-answer-id="${pick}"]`).click();
  return id;
}

test('settings, battle history and mistakes survive reloads; practice clears a mistake', async ({ page }, testInfo) => {
  test.setTimeout(90_000);
  const problems = watchForProblems(page);
  const shot = (name: string) =>
    page.screenshot({ path: testInfo.outputPath(`${testInfo.project.name}-${name}.png`), fullPage: true });

  // Settings: a weak opponent, saved in the browser.
  await page.goto('./#/settings');
  await expect(page.getByText('Dữ liệu chỉ được lưu trong trình duyệt này')).toBeVisible();
  await expect(page.getByTestId('settings-status')).toHaveText('Đang dùng cài đặt mặc định.');
  await page.getByLabel(/^Máu của đối thủ/).fill('100');
  await expect(page.getByLabel('Độ khó')).toHaveValue('custom');
  await page.getByRole('button', { name: 'Lưu', exact: true }).click();
  await expect(page.getByTestId('settings-status')).toHaveText('Đã lưu cài đặt.');
  await shot('1-settings');

  await page.reload();
  await expect(page.getByLabel(/^Máu của đối thủ/)).toHaveValue('100');
  await expect(page.getByTestId('settings-status')).toHaveText('Đang dùng cài đặt của bạn.');
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);

  // A battle with the saved settings: one mistake, then a knockout.
  await page.goto('./#/select');
  const groups = page.getByRole('radiogroup');
  await groups.nth(0).getByRole('radio', { name: /Momo/ }).click();
  await groups.nth(1).getByRole('radio', { name: /Yuki/ }).click();
  await page.getByRole('button', { name: 'Vào sân đấu' }).click();
  const battle = page.getByTestId('battle');
  await expect(battle).toHaveAttribute('data-battle-state', 'questionActive', { timeout: 20_000 });
  await expect(page.getByTestId('opponent-hp')).toHaveText('110 / 110');

  const missed = await answerCurrent(page, false);
  await expect(battle).toHaveAttribute('data-battle-state', 'feedback');
  await page.getByRole('button', { name: 'Tiếp tục' }).click();
  await expect(battle).toHaveAttribute('data-battle-state', 'questionActive');
  await answerCurrent(page, true);
  await expect(page).toHaveURL(/#\/result$/, { timeout: 15_000 });
  await expect(page.getByTestId('result-headline')).toHaveText('Chiến thắng!');

  // Progress and the mistake are still there after a reload.
  await page.goto('./#/progress');
  await page.reload();
  const stats = page.getByTestId('overall-stats');
  await expect(stats).toContainText('Số trận1');
  await expect(stats).toContainText('Thắng1');
  await expect(stats).toContainText('Độ chính xác50%');
  await expect(page.getByTestId('battle-history').getByRole('listitem')).toHaveCount(1);
  await expect(page.getByTestId('battle-history')).toContainText('Momo đấu Yuki');
  await shot('2-progress');

  await page.getByRole('link', { name: '1 câu cần ôn lại' }).click();
  await expect(page).toHaveURL(/#\/review$/);
  await expect(page.locator(`li[data-question-id="${missed}"]`)).toContainText('Đáp án đúng');
  await shot('3-review');

  // Practise the mistake twice: it is mastered and leaves the list.
  await page.getByRole('link', { name: 'Luyện tập các câu này' }).click();
  for (const round of [1, 2]) {
    await expect(page.getByTestId('practice-position')).toHaveText('Câu 1 / 1');
    expect(await answerCurrent(page, true)).toBe(missed);
    await expect(page.getByTestId('feedback')).toHaveAttribute('data-outcome', 'correct');
    if (round === 1) await shot('4-practice');
    await page.getByRole('button', { name: 'Xem kết quả' }).click();
    await expect(page.getByTestId('practice-done')).toContainText('Đúng 1 / 1 câu');
    await page.getByRole('button', { name: 'Luyện tiếp' }).click();
  }
  await expect(page.getByText('Không có câu nào cần ôn. Tuyệt vời!')).toBeVisible();

  await page.goto('./#/review');
  await page.reload();
  await expect(page.getByText('Không có câu nào cần ôn. Tuyệt vời!')).toBeVisible();

  // Deleting progress keeps the settings.
  await page.goto('./#/progress');
  await page.getByRole('button', { name: 'Xóa toàn bộ tiến độ' }).click();
  await page.getByRole('button', { name: 'Xóa thật (không thể khôi phục)' }).click();
  await expect(page.getByText('Chưa có trận nào được ghi lại. Hãy đấu một trận!')).toBeVisible();
  await page.reload();
  await expect(page.getByTestId('overall-stats')).toContainText('Số trận0');
  await page.goto('./#/settings');
  await expect(page.getByLabel(/^Máu của đối thủ/)).toHaveValue('100');

  expect(problems).toEqual([]);
});

test('settings files: export, a rejected import, an accepted import, and restoring defaults', async ({ page }) => {
  const problems = watchForProblems(page);
  await page.goto('./#/settings');
  await page.getByLabel(/^Máu của bạn/).fill('750');

  // Export what is on screen.
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Xuất tệp JSON' }).click()]);
  expect(download.suggestedFilename()).toBe('japanese-quiz-battle-settings.json');
  const exported = readFileSync(await download.path(), 'utf8');
  expect(JSON.parse(exported)).toMatchObject({ schemaVersion: 1, difficulty: 'custom', battle: { playerHP: 750, enemyHP: 1000 } });

  // A broken file changes nothing and says why.
  const input = page.locator('input[type="file"]');
  await input.setInputFiles({ name: 'broken.json', mimeType: 'application/json', buffer: Buffer.from('{ "battle": { "playerHP": -3, "enemyHp": 5 } }') });
  const alert = page.getByRole('alert');
  await expect(alert).toContainText('Tệp không hợp lệ. Cài đặt hiện tại được giữ nguyên');
  await expect(alert).toContainText('battle.playerHP');
  await expect(alert).toContainText('enemyHp');
  await expect(page.getByLabel(/^Máu của bạn/)).toHaveValue('750');

  // The exported file, edited, imports and is saved.
  const edited = JSON.stringify({ ...(JSON.parse(exported) as object), learning: { feedback: 'afterBattle' } });
  await input.setInputFiles({ name: 'settings.json', mimeType: 'application/json', buffer: Buffer.from(edited) });
  await expect(page.getByTestId('settings-status')).toHaveText('Đã nhập và lưu cài đặt.');
  await expect(alert).toHaveCount(0);
  await page.reload();
  await expect(page.getByLabel(/^Máu của bạn/)).toHaveValue('750');
  await expect(page.getByLabel('Giải thích đáp án')).toHaveValue('afterBattle');

  // Back to the defaults, for good.
  await page.getByRole('button', { name: 'Về mặc định' }).click();
  await expect(page.getByTestId('settings-status')).toHaveText('Đã trở về cài đặt mặc định.');
  await page.reload();
  await expect(page.getByLabel(/^Máu của bạn/)).toHaveValue('1000');
  await expect(page.getByTestId('settings-status')).toHaveText('Đang dùng cài đặt mặc định.');

  expect(problems).toEqual([]);
});
