import { expect, test, type ConsoleMessage, type Page } from '@playwright/test';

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

test('menu → fighter selection → arena, with no console errors', async ({ page }, testInfo) => {
  const problems = watchForProblems(page);
  const shot = (name: string) =>
    page.screenshot({ path: testInfo.outputPath(`${testInfo.project.name}-${name}.png`), fullPage: true });

  // Main menu, Vietnamese by default.
  await page.goto('./');
  await expect(page.locator('html')).toHaveAttribute('lang', 'vi');
  await expect(page.getByText('日本語クイズバトル')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Bắt đầu trận đấu' })).toBeVisible();
  await shot('1-menu');

  // Fighter selection: start is locked until both sides are chosen.
  await page.getByRole('link', { name: 'Bắt đầu trận đấu' }).click();
  await expect(page).toHaveURL(/#\/select$/);
  const start = page.getByRole('button', { name: 'Vào sân đấu' });
  await expect(start).toBeDisabled();

  const groups = page.getByRole('radiogroup');
  await groups.nth(0).getByRole('radio', { name: /Akari/ }).click();
  await expect(start).toBeDisabled();
  await groups.nth(1).getByRole('radio', { name: /Ren/ }).click();
  await expect(groups.nth(0).getByRole('radio', { name: /Akari/ })).toHaveAttribute('aria-checked', 'true');
  await expect(groups.nth(1).getByRole('radio', { name: /Ren/ })).toHaveAttribute('aria-checked', 'true');
  await expect(start).toBeEnabled();
  await shot('2-select');

  // Arena: Phaser reports ready and has drawn a canvas of real size.
  await start.click();
  await expect(page).toHaveURL(/#\/battle$/);
  await expect(page.locator('[data-stage="ready"]')).toBeVisible({ timeout: 20_000 });
  const canvas = page.locator('[data-stage] canvas');
  await expect(canvas).toHaveCount(1);
  const box = await canvas.boundingBox();
  expect(box?.width).toBeGreaterThan(250);
  expect(box?.height).toBeGreaterThan(150);

  // The stage is not blank: the frame contains many distinct colours.
  await page.waitForTimeout(400);
  const stageShot = await page.locator('[data-stage]').screenshot();
  expect(stageShot.byteLength).toBeGreaterThan(8_000);

  // Japanese renders with the bundled typeface and with furigana.
  const question = page.getByTestId('question-text');
  await expect(question).toContainText('学校');
  await expect(question.locator('rt').first()).toHaveText('わたし');
  await page.evaluate(() => document.fonts.ready);
  const fontLoaded = await page.evaluate(() => document.fonts.check('700 24px "Noto Sans JP Variable"', '私学校行'));
  expect(fontLoaded).toBe(true);
  const family = await question.locator('[lang="ja"]').evaluate((element) => getComputedStyle(element).fontFamily);
  expect(family).toContain('Noto Sans JP');

  // Nothing overflows the viewport horizontally.
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(1);
  await shot('3-arena');

  // The preview is interactive and the language switch leaves Japanese untouched.
  await page.getByRole('button', { name: 'Câu khác' }).click();
  await expect(question).toContainText('図書館');
  await page.getByRole('button', { name: 'English' }).click();
  await expect(page.getByRole('heading', { name: 'Arena' })).toBeVisible();
  await expect(question).toContainText('図書館');
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');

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

  await page.goto('./#/about');
  await expect(page.getByRole('heading', { name: 'About' })).toBeVisible();

  expect(problems).toEqual([]);
});
