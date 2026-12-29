import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../..');

/** Automated WCAG 2.1 A and AA rules. They find a part of the possible problems, not all of them. */
async function violations(page: Page): Promise<string[]> {
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  return results.violations.map(
    (violation) => `${violation.id} (${violation.impact ?? 'n/a'}): ${violation.nodes.map((node) => node.target.join(' ')).join(' | ')}`,
  );
}

async function startBattle(page: Page): Promise<void> {
  await page.goto('./#/select');
  const groups = page.getByRole('radiogroup');
  await groups.nth(0).getByRole('radio', { name: /Momo/ }).click();
  await groups.nth(1).getByRole('radio', { name: /Yuki/ }).click();
  await page.getByRole('button', { name: 'Vào sân đấu' }).click();
  await expect(page.getByTestId('battle')).toHaveAttribute('data-battle-state', 'questionActive', { timeout: 20_000 });
}

const pages: [name: string, open: (page: Page) => Promise<void>][] = [
  ['main menu', async (page) => void (await page.goto('./'))],
  ['fighter selection', async (page) => void (await page.goto('./#/select'))],
  ['two-player lobby', async (page) => void (await page.goto('./#/versus'))],
  [
    'fighters and moves',
    async (page) => {
      await page.goto('./#/fighters');
      // Checked once the stage is up and the buttons have finished changing colour, not halfway through.
      await expect(page.locator('[data-stage="ready"]')).toBeVisible({ timeout: 20_000 });
      await expect(page.getByRole('button', { name: 'Thử chiêu Trảm' })).toBeEnabled();
      await page.waitForTimeout(400);
    },
  ],
  ['practice', async (page) => void (await page.goto('./#/practice'))],
  ['review, empty', async (page) => void (await page.goto('./#/review'))],
  ['progress, empty', async (page) => void (await page.goto('./#/progress'))],
  ['question packs', async (page) => void (await page.goto('./#/packs'))],
  ['settings', async (page) => void (await page.goto('./#/settings'))],
  ['about', async (page) => void (await page.goto('./#/about'))],
  ['unknown address', async (page) => void (await page.goto('./#/nowhere'))],
  [
    'import preview',
    async (page) => {
      await page.goto('./#/packs/import');
      await page.locator('input[type="file"]').setInputFiles(resolve(root, 'public/templates/question-pack-template.csv'));
      await expect(page.getByTestId('import-summary')).toBeVisible();
      await page.getByTestId('draft').first().getByRole('button', { name: 'Sửa' }).click();
    },
  ],
  ['battle, question shown', startBattle],
  [
    'battle, paused',
    async (page) => {
      await startBattle(page);
      await page.keyboard.press('Escape');
      await expect(page.getByTestId('battle')).toHaveAttribute('data-battle-state', 'paused');
    },
  ],
];

for (const [name, open] of pages) {
  test(`no automatically detectable accessibility problem: ${name}`, async ({ page }) => {
    await open(page);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    expect(await violations(page)).toEqual([]);
  });
}

test('a whole battle round can be played with the keyboard alone', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'A hardware keyboard is a desktop matter.');

  /** Presses Tab until the wanted element has focus, as a keyboard user would. */
  async function tabTo(target: Locator): Promise<void> {
    for (let presses = 0; presses < 60; presses++) {
      if (await target.evaluate((element) => element === document.activeElement)) return;
      await page.keyboard.press('Tab');
    }
    throw new Error('The element cannot be reached with the Tab key.');
  }
  const focusedText = (): Promise<string> => page.evaluate(() => document.activeElement?.textContent?.trim() ?? '');

  await page.goto('./');
  await tabTo(page.getByRole('link', { name: 'Bắt đầu trận đấu' }));
  await page.keyboard.press('Enter');

  // Arriving on a page puts focus on its heading.
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
  expect(await focusedText()).toBe('Chọn đấu sĩ');

  const groups = page.getByRole('radiogroup');
  await tabTo(groups.nth(0).getByRole('radio', { name: /Momo/ }));
  await page.keyboard.press('Space');
  await tabTo(groups.nth(1).getByRole('radio', { name: /Yuki/ }));
  await page.keyboard.press('Space');
  await tabTo(page.getByRole('button', { name: 'Vào sân đấu' }));
  await page.keyboard.press('Enter');

  const battle = page.getByTestId('battle');
  await expect(battle).toHaveAttribute('data-battle-state', 'questionActive', { timeout: 20_000 });

  // Escape pauses and resumes; the question is hidden meanwhile.
  await page.keyboard.press('Escape');
  await expect(battle).toHaveAttribute('data-battle-state', 'paused');
  await page.keyboard.press('Escape');
  await expect(battle).toHaveAttribute('data-battle-state', 'questionActive');

  // A number key answers.
  await page.keyboard.press('2');
  await expect(page.getByTestId('feedback')).toHaveAttribute('data-outcome', /^(correct|incorrect)$/);
});

test('with reduced motion requested, the battle still plays through an answer', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await startBattle(page);
  await page.keyboard.press('1');
  await expect(page.getByTestId('feedback')).toHaveAttribute('data-outcome', /^(correct|incorrect)$/);
  // The round goes on to the next question, so the stage reported the end of its animation.
  await expect(page.getByTestId('battle')).toHaveAttribute('data-battle-state', /^(questionActive|finished)$/, { timeout: 20_000 });
});
