import { expect, test, type ConsoleMessage, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/** Collects console errors, page errors and failed requests for the whole test. */
function watchForProblems(page: Page): string[] {
  const problems: string[] = [];
  page.on('console', (message: ConsoleMessage) => {
    if (message.type() === 'error') problems.push(`console: ${message.text()}`);
  });
  page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));
  page.on('requestfailed', (request) => problems.push(`requestfailed: ${request.url()}`));
  page.on('response', (response) => {
    if (response.status() >= 400) problems.push(`http ${response.status()}: ${response.url()}`);
  });
  return problems;
}

const pack = JSON.parse(readFileSync(resolve(import.meta.dirname, '../../public/question-packs/n5-starter.json'), 'utf8')) as {
  questions: { id: string; correctAnswer: string }[];
};
const correctAnswers = new Map(pack.questions.map((question) => [question.id, question.correctAnswer]));

/** Clicks the right or a wrong answer to the question on screen and returns the question id. */
async function answerCurrent(page: Page, correctly: boolean): Promise<string> {
  await expect(page.getByTestId('battle')).toHaveAttribute('data-battle-state', 'questionActive');
  const id = (await page.getByTestId('question-text').getAttribute('data-question-id')) ?? '';
  const correct = correctAnswers.get(id);
  expect(correct, `question ${id} is in the bundled pack`).toBeTruthy();
  const pick = correctly ? correct : ['A', 'B', 'C', 'D'].find((candidate) => candidate !== correct);
  await page.locator(`button[data-answer-id="${pick}"]`).click();
  return id;
}

test('a full battle: menu → fighters → questions → victory → results → rematch', async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  const problems = watchForProblems(page);
  const shot = (name: string) =>
    page.screenshot({ path: testInfo.outputPath(`${testInfo.project.name}-${name}.png`), fullPage: true });

  // Main menu, Vietnamese by default.
  await page.goto('./');
  await expect(page.locator('html')).toHaveAttribute('lang', 'vi');
  await expect(page.getByText('日本語クイズバトル')).toBeVisible();
  await page.getByRole('link', { name: 'Bắt đầu trận đấu' }).click();

  // Fighter selection: start is locked until both sides are chosen.
  await expect(page).toHaveURL(/#\/select$/);
  const start = page.getByRole('button', { name: 'Vào sân đấu' });
  await expect(start).toBeDisabled();
  const groups = page.getByRole('radiogroup');
  await groups.nth(0).getByRole('radio', { name: /Momo/ }).click();
  await groups.nth(1).getByRole('radio', { name: /Yuki/ }).click();
  await expect(start).toBeEnabled();
  // The chosen fighters stand on a preview of the arena.
  const preview = page.getByRole('img', { name: 'Xem trước: Momo đấu với Yuki' });
  await expect(page.locator('.select-preview [data-stage="ready"]')).toBeVisible({ timeout: 20_000 });
  await expect(preview).toHaveAttribute('data-renderer', 'arena');
  await expect(page.getByTestId('preview-left')).toHaveAttribute('data-chosen', 'true');
  await start.click();

  // Arena: the stage reports ready and has drawn a canvas of real size.
  await expect(page).toHaveURL(/#\/battle$/);
  await expect(page.locator('[data-stage="ready"]')).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('[data-renderer]')).toHaveAttribute('data-renderer', 'arena');
  const canvas = page.locator('[data-stage] canvas');
  await expect(canvas).toHaveCount(1);
  const box = await canvas.boundingBox();
  expect(box?.width).toBeGreaterThan(250);
  expect(box?.height).toBeGreaterThan(120);
  await expect(page.getByTestId('player-hp')).toHaveText('1000 / 1000');
  await expect(page.getByTestId('opponent-hp')).toHaveText('1100 / 1100');

  // The first question arrives after the intro, in the bundled Japanese typeface.
  const battle = page.getByTestId('battle');
  await expect(battle).toHaveAttribute('data-battle-state', 'questionActive', { timeout: 10_000 });
  const question = page.getByTestId('question-text');
  await expect(page.getByRole('group', { name: 'Các đáp án' }).getByRole('button')).toHaveCount(4);
  await page.evaluate(() => document.fonts.ready);
  // The typeface is split by character range, so check the kana and kanji actually on screen
  // (the hidden fallback brackets around readings are Latin and never drawn).
  const shown = ((await question.locator('[lang="ja"]').first().textContent()) ?? '').replace(/[^\u3040-\u30ff\u4e00-\u9fff]/g, '');
  expect(shown.length).toBeGreaterThan(0);
  await expect
    .poll(() => page.evaluate((text) => document.fonts.check('700 24px "Noto Sans JP Variable"', text), shown))
    .toBe(true);
  const family = await question.locator('[lang="ja"]').evaluate((element) => getComputedStyle(element).fontFamily);
  expect(family).toContain('Noto Sans JP');
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(await overflow()).toBeLessThanOrEqual(1);
  await shot('1-question');

  // The question clock is running.
  const secondsBefore = Number(await page.getByTestId('question-seconds').textContent());
  await page.waitForTimeout(1300);
  expect(Number(await page.getByTestId('question-seconds').textContent())).toBeLessThan(secondsBefore);

  // Pausing covers the question and stops the clocks.
  await page.getByRole('button', { name: 'Tạm dừng' }).click();
  await expect(page.getByRole('dialog', { name: 'Đã tạm dừng' })).toBeVisible();
  await expect(question).toHaveCount(0);
  const clockWhilePaused = await page.getByTestId('battle-clock').textContent();
  await shot('2-paused');
  await page.waitForTimeout(1200);
  await expect(page.getByTestId('battle-clock')).toHaveText(clockWhilePaused ?? '');
  await page.keyboard.press('Escape');
  await expect(battle).toHaveAttribute('data-battle-state', 'questionActive');

  // A wrong answer: the player is hit, and the correct answer is explained.
  const missed = await answerCurrent(page, false);
  const feedback = page.getByTestId('feedback');
  await expect(feedback).toHaveAttribute('data-outcome', 'incorrect');
  await expect(page.getByTestId('player-hp')).toHaveText('970 / 1000');
  await expect(feedback).toContainText('Đáp án đúng');
  await expect(feedback).toContainText('Giải thích');
  await expect(battle).toHaveAttribute('data-battle-state', 'feedback');
  await shot('3-wrong-answer');
  await page.getByRole('button', { name: 'Tiếp tục' }).click();

  // A correct answer: the opponent loses exactly the damage reported.
  // The feedback for a correct answer is on screen for about two seconds, so
  // everything is read in one step instead of in several that could straddle the next question.
  await answerCurrent(page, true);
  const afterHit = await page.evaluate(() => ({
    outcome: document.querySelector('[data-testid="feedback"]')?.getAttribute('data-outcome') ?? null,
    feedback: document.querySelector('[data-testid="feedback"]')?.textContent ?? '',
  }));
  expect(afterHit.outcome).toBe('correct');
  const dealt = Number(afterHit.feedback.match(/Gây (\d+) sát thương/)?.[1]);
  expect(dealt).toBeGreaterThanOrEqual(20);
  // The HP on screen changes when the blow is seen to land, a moment after the answer.
  await expect(page.getByTestId('opponent-hp')).toHaveText(`${1100 - dealt} / 1100`);
  await page.locator('[data-stage]').screenshot({ path: testInfo.outputPath(`${testInfo.project.name}-4-attack.png`) });
  await shot('5-correct-answer');

  // Keep answering correctly, by keyboard where possible, until the opponent is knocked out.
  for (let round = 0; round < 40; round++) {
    const state = await battle.getAttribute('data-battle-state');
    if (state === 'victory') break;
    if (state === 'feedback') await page.keyboard.press('Enter');
    else if (state === 'questionActive') await answerCurrent(page, true);
    await expect(battle).toHaveAttribute('data-battle-state', /^(questionActive|feedback|victory)$/);
  }
  await expect(battle).toHaveAttribute('data-battle-state', 'victory');
  await expect(page.getByTestId('opponent-hp')).toHaveText('0 / 1100');
  await expect(page.getByTestId('ending')).toHaveText('Chiến thắng!');
  await page.waitForTimeout(700);
  await shot('6-victory');

  // Results: figures, and the missed question available for review.
  await expect(page).toHaveURL(/#\/result$/, { timeout: 10_000 });
  await expect(page.getByTestId('result-headline')).toHaveText('Chiến thắng!');
  await expect(page.getByTestId('result-reason')).toHaveText('Hạ gục đối thủ');
  const stats = page.getByTestId('result-stats');
  await expect(stats).toContainText('Sai1');
  await expect(stats).toContainText('Sát thương gây ra1100');
  await expect(stats).toContainText('Máu đã mất30');
  await page.getByRole('button', { name: 'Xem lại 1 câu sai' }).click();
  await expect(page.locator(`li[data-question-id="${missed}"]`)).toContainText('Đáp án đúng');
  expect(await overflow()).toBeLessThanOrEqual(1);
  await shot('7-result');

  // A rematch starts again from full HP and question 1.
  await page.getByRole('link', { name: 'Đấu lại' }).click();
  await expect(page).toHaveURL(/#\/battle$/);
  await expect(page.getByTestId('battle')).toHaveAttribute('data-battle-state', 'questionActive', { timeout: 20_000 });
  await expect(page.getByTestId('player-hp')).toHaveText('1000 / 1000');
  await expect(page.getByTestId('opponent-hp')).toHaveText('1100 / 1100');
  await expect(page.getByText('Câu 1', { exact: true })).toBeVisible();

  // The interface language can change mid-battle; the Japanese stays as it is.
  const japanese = await page.getByTestId('question-text').textContent();
  await page.getByRole('button', { name: 'English' }).click();
  await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible();
  await expect(page.getByTestId('question-text')).toHaveText(japanese ?? '');

  expect(problems).toEqual([]);
});
test('the language choice survives a reload, and the arena cannot open without fighters', async ({ page }) => {
  const problems = watchForProblems(page);

  await page.goto('./');
  await page.getByRole('button', { name: 'English' }).click();
  await expect(page.getByRole('link', { name: 'Start battle' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('link', { name: 'Start battle' })).toBeVisible();

  await page.goto('./#/battle');
  await expect(page.getByText('No fighters chosen')).toBeVisible();
  await page.getByRole('link', { name: 'Go to fighter selection' }).click();
  await expect(page).toHaveURL(/#\/select$/);

  await page.goto('./#/result');
  await expect(page.getByText('No result yet')).toBeVisible();

  await page.goto('./#/about');
  await expect(page.getByRole('heading', { name: 'About' })).toBeVisible();

  expect(problems).toEqual([]);
});
