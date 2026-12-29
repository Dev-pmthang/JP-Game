import { expect, test, type Page } from '@playwright/test';

/** Console errors, page errors and failed requests during a test. */
function watchForProblems(page: Page): string[] {
  const problems: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(`console: ${message.text()}`);
  });
  page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));
  page.on('response', (response) => {
    if (response.status() >= 400) problems.push(`http ${response.status()}: ${response.url()}`);
  });
  return problems;
}

/** Set ROSTER_SHOTS to a folder to keep pictures of what the tests saw. */
const shots = process.env.ROSTER_SHOTS;
const keep = async (page: Page, name: string, selector?: string): Promise<void> => {
  if (!shots || test.info().project.name !== 'desktop') return;
  const path = `${shots}/${name}.png`;
  if (selector) await page.locator(selector).first().screenshot({ path });
  else await page.screenshot({ path });
};

test('a stage fighter plays all four of its moves on the jointed arena', async ({ page }) => {
  test.setTimeout(90_000);
  const problems = watchForProblems(page);
  await page.goto('./#/fighters');
  await expect(page.getByRole('radio')).toHaveCount(22);
  await page.getByRole('radio', { name: /Kasumi/ }).click();

  const stage = page.getByRole('img', { name: /Kasumi/ });
  await expect(page.locator('[data-stage="ready"]')).toBeVisible({ timeout: 20_000 });
  await expect(stage).toHaveAttribute('data-renderer', 'arena');
  await keep(page, 'fighters-page');

  const arena = '.relative:has(> [data-stage])';
  for (const [move, tier, picture] of [
    ['Hồ Hỏa', 'normal', null],
    ['Huyễn Nguyệt', 'special', 'move-glimpse'],
    ['Cửu Vĩ', 'ultimate', 'move-painting'],
    ['Hồ Giá', 'finisher', 'move-painting'],
  ] as const) {
    const button = page.getByRole('button', { name: `Thử chiêu ${move}` });
    await expect(button).toBeEnabled({ timeout: 15_000 });
    await button.click();
    await expect(page.getByTestId('skill-callout')).toHaveAttribute('data-tier', tier);
    await expect(stage).toHaveAttribute('data-move', tier);
    if (picture) await expect(page.getByTestId(picture)).toBeAttached();
    else await expect(page.getByTestId('move-glimpse')).toHaveCount(0);
    await page.waitForTimeout(tier === 'normal' || tier === 'special' ? 700 : 400);
    await keep(page, `kasumi-${tier}`, arena);
    if (tier === 'ultimate') {
      // The painting gives way to the move itself.
      await expect(page.getByTestId('move-painting')).toBeHidden({ timeout: 5_000 });
      await page.waitForTimeout(700);
      await keep(page, 'kasumi-ultimate-world', arena);
    }
  }
  await expect(page.getByRole('button', { name: 'Thử chiêu Hồ Hỏa' })).toBeEnabled({ timeout: 15_000 });
  expect(problems).toEqual([]);
});

test('two stage fighters can be chosen and meet in a battle', async ({ page }) => {
  test.setTimeout(90_000);
  const problems = watchForProblems(page);
  await page.goto('./#/select');
  const groups = page.getByRole('radiogroup');
  // Fighters are listed under the place they come from.
  await expect(groups.nth(0).getByText('Thành Lôi Hỏa')).toBeVisible();
  await groups.nth(0).getByRole('radio', { name: /Raika/ }).click();
  await groups.nth(1).getByRole('radio', { name: /Enma/ }).click();

  await expect(page.getByRole('img', { name: 'Xem trước: Raika đấu với Enma' })).toHaveAttribute('data-renderer', 'arena', { timeout: 20_000 });
  await keep(page, 'select-page');
  await page.getByRole('button', { name: 'Vào sân đấu' }).click();

  await expect(page).toHaveURL(/#\/battle$/);
  await expect(page.locator('[data-stage="ready"]')).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('[data-renderer]')).toHaveAttribute('data-renderer', 'arena');
  // The elite and the boss are tougher than an ordinary fighter.
  await expect(page.getByTestId('player-hp')).toHaveText('1100 / 1100');
  await expect(page.getByTestId('opponent-hp')).toHaveText('1200 / 1200');
  await page.waitForTimeout(500);
  await keep(page, 'battle');
  expect(problems).toEqual([]);
});
