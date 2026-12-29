import { expect, test, type Page } from '@playwright/test';
import { crc32, deflateSync } from 'node:zlib';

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

const FRAME = { width: 96, height: 128 };

/**
 * A sprite sheet of three frames made here, so the test needs no artwork:
 * a figure standing ready (pink), striking (yellow, arm out) and struck (blue, leaning back).
 */
function makeSheet(): Buffer {
  const frames = 3;
  const width = FRAME.width * frames;
  const rows: Buffer[] = [];
  const colours = [
    [255, 70, 140],
    [255, 220, 60],
    [80, 150, 255],
  ];
  for (let y = 0; y < FRAME.height; y += 1) {
    const row = Buffer.alloc(1 + width * 4);
    for (let x = 0; x < width; x += 1) {
      const frame = Math.floor(x / FRAME.width);
      const fx = x % FRAME.width;
      const lean = frame === 2 ? Math.round((FRAME.height - y) / 8) : 0;
      const body = fx >= 34 - lean && fx < 62 - lean && y >= 40;
      const head = (fx - 48 + lean) ** 2 + (y - 24) ** 2 < 18 ** 2;
      const arm = frame === 1 && fx >= 62 && fx < 94 && y >= 56 && y < 66;
      if (body || head || arm) {
        const colour = colours[frame] ?? [255, 255, 255];
        row.set([...(head ? [255, 224, 200] : colour), 255], 1 + x * 4);
      }
    }
    rows.push(row);
  }
  const chunk = (type: string, data: Buffer): Buffer => {
    const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const check = Buffer.alloc(4);
    check.writeUInt32BE(crc32(body));
    return Buffer.concat([length, body, check]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(FRAME.height, 4);
  header.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(Buffer.concat(rows))),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/**
 * Serves the bundled fighters, with Momo changed to have no jointed painting
 * and a sprite sheet of whole figures at `sheet`, so the sprite stage is used.
 */
async function giveMomoArtwork(page: Page, sheet: string): Promise<void> {
  await page.route('**/data/characters.json', async (route) => {
    const response = await route.fetch();
    const characters = (await response.json()) as { id: string; visual: Record<string, unknown> }[];
    const momo = characters.find((character) => character.id === 'momo');
    if (!momo) throw new Error('Momo is not in the bundled characters');
    const withoutRig = { ...momo.visual };
    delete withoutRig.rig;
    momo.visual = {
      ...withoutRig,
      type: 'spritesheet',
      framing: 'full',
      sheet,
      frameWidth: FRAME.width,
      frameHeight: FRAME.height,
      animations: { idle: { frames: [0, 0] }, attack: { frames: [1, 1] }, hit: { frames: [2, 2] } },
    };
    await route.fulfill({ response, json: characters });
  });
}

const fallbackWarnings = (page: Page): string[] => {
  const warnings: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'warning' && message.text().includes('drawing the fighter by code')) warnings.push(message.text());
  });
  return warnings;
};

test('the fighters page plays every move of both fighters', async ({ page }, testInfo) => {
  const problems = watchForProblems(page);
  await page.goto('./');
  await page.getByRole('link', { name: 'Đấu sĩ & chiêu thức' }).click();
  await expect(page).toHaveURL(/#\/fighters$/);
  await expect(page.locator('[data-stage="ready"]')).toBeVisible({ timeout: 20_000 });

  // Both fighters have a jointed painting, so they are shown on the 2.5D arena.
  const stage = page.locator('[data-renderer]');
  await expect(stage).toHaveAttribute('data-renderer', 'arena');
  await expect(stage.locator('canvas')).toHaveCount(1);
  await expect(stage).toHaveAttribute('data-move', 'idle');

  const tiers = ['normal', 'special', 'ultimate', 'finisher'];
  const fighters: [string, string[]][] = [
    ['Momo', ['Trảm', 'Bão Hoa', 'Anh Đào Mãn Khai', 'Nhất Thiểm']],
    ['Yuki', ['Tinh Đạn', 'Mưa Sao', 'Nguyệt Thực', 'Nguyệt Lạc']],
  ];
  for (const [fighter, moves] of fighters) {
    await page.getByRole('radio', { name: new RegExp(fighter) }).click();
    await expect(page.locator('[data-stage="ready"]')).toBeVisible({ timeout: 20_000 });
    for (const move of moves) {
      const button = page.getByRole('button', { name: `Thử chiêu ${move}` });
      await expect(button).toBeEnabled();
      await button.click();
      await expect(page.getByTestId('skill-callout')).toContainText(move);
      // The stage plays the tier the move belongs to, whichever side the fighter stands on.
      await expect(stage).toHaveAttribute('data-move', tiers[moves.indexOf(move)] ?? '');
      // Caught mid-move, for the report.
      await page.waitForTimeout(700);
      await page.screenshot({ path: testInfo.outputPath(`${testInfo.project.name}-${fighter}-${moves.indexOf(move)}.png`) });
      // The stage reports the end of the move, which frees the buttons again.
      await expect(button).toBeEnabled({ timeout: 15_000 });
    }
    // Once the last move is over the fighters stand ready again.
    await expect(stage).toHaveAttribute('data-move', 'idle', { timeout: 10_000 });
  }
  expect(problems).toEqual([]);
});

test('with reduced motion the big moves are played without their cut-in', async ({ page }) => {
  const problems = watchForProblems(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./#/fighters');
  await expect(page.locator('[data-stage="ready"]')).toBeVisible({ timeout: 20_000 });
  const stage = page.locator('[data-renderer="arena"]');
  const button = page.getByRole('button', { name: 'Thử chiêu Nhất Thiểm' });
  await button.click();
  // The finisher is announced, and shown as the ultimate's plain clip.
  await expect(page.getByTestId('skill-callout')).toContainText('Kết liễu!');
  await expect(stage).toHaveAttribute('data-move', 'ultimate');
  await expect(button).toBeEnabled({ timeout: 5_000 });
  expect(problems).toEqual([]);
});

test('the sprite stage takes over when the jointed paintings cannot be loaded', async ({ page }) => {
  const warnings: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'warning' && message.text().includes('using the sprite stage')) warnings.push(message.text());
  });
  await page.route('**/characters/*/layers.webp', (route) => route.fulfill({ status: 404, body: 'not found' }));

  await page.goto('./#/fighters');
  await expect(page.locator('[data-stage="ready"]')).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('[data-renderer]')).toHaveAttribute('data-renderer', 'sprites');
  await expect(page.locator('[data-stage] canvas')).toHaveCount(1);
  const button = page.getByRole('button', { name: 'Thử chiêu Trảm' });
  await button.click();
  await expect(button).toBeEnabled({ timeout: 10_000 });
  expect(warnings).toHaveLength(1);
});

test('a fighter with a sprite sheet is shown from the artwork', async ({ page }, testInfo) => {
  const problems = watchForProblems(page);
  const warnings = fallbackWarnings(page);
  await giveMomoArtwork(page, 'test-art/momo.png');
  await page.route('**/test-art/momo.png', (route) => route.fulfill({ contentType: 'image/png', body: makeSheet() }));

  await page.goto('./#/fighters');
  await expect(page.locator('[data-stage="ready"]')).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('[data-renderer]')).toHaveAttribute('data-renderer', 'sprites');
  await page.screenshot({ path: testInfo.outputPath(`${testInfo.project.name}-artwork-ready.png`) });
  const button = page.getByRole('button', { name: 'Thử chiêu Bão Hoa' });
  await button.click();
  await page.waitForTimeout(260);
  await page.screenshot({ path: testInfo.outputPath(`${testInfo.project.name}-artwork-striking.png`) });
  await expect(button).toBeEnabled({ timeout: 10_000 });

  expect(warnings).toEqual([]);
  expect(problems).toEqual([]);
});

test('a sprite sheet that cannot be loaded falls back to the drawn fighter', async ({ page }) => {
  const warnings = fallbackWarnings(page);
  await giveMomoArtwork(page, 'test-art/missing.png');
  await page.route('**/test-art/missing.png', (route) => route.fulfill({ status: 404, body: 'not found' }));

  await page.goto('./#/fighters');
  await expect(page.locator('[data-stage="ready"]')).toBeVisible({ timeout: 20_000 });
  const button = page.getByRole('button', { name: 'Thử chiêu Trảm' });
  await button.click();
  await expect(button).toBeEnabled({ timeout: 10_000 });
  expect(warnings).toHaveLength(1);
});