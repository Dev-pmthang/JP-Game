import { expect, test, type Page } from '@playwright/test';

/** Console errors and page errors during a test. */
function watchForProblems(page: Page): string[] {
  const problems: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(`console: ${message.text()}`);
  });
  page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));
  return problems;
}

/**
 * Listens in on whatever the page sends to the loudspeakers: every node
 * connected to an audio context's output is also connected to a meter.
 */
async function tapTheOutput(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const meters = new Map<BaseAudioContext, AnalyserNode>();
    const connect = AudioNode.prototype.connect as (this: AudioNode, ...args: unknown[]) => unknown;
    AudioNode.prototype.connect = function (this: AudioNode, ...args: unknown[]) {
      const [target] = args;
      if (target instanceof AudioDestinationNode) {
        let meter = meters.get(this.context);
        if (!meter) {
          meter = this.context.createAnalyser();
          meter.fftSize = 2048;
          meters.set(this.context, meter);
        }
        connect.call(this, meter);
      }
      return connect.apply(this, args);
    } as typeof AudioNode.prototype.connect;
    Object.assign(window, {
      soundMeter: () => {
        let peak = 0;
        let state = 'none';
        for (const [context, meter] of meters) {
          state = context.state;
          const samples = new Float32Array(meter.fftSize);
          meter.getFloatTimeDomainData(samples);
          for (const sample of samples) peak = Math.max(peak, Math.abs(sample));
        }
        return { peak, state, contexts: meters.size };
      },
    });
  });
}

type Meter = { peak: number; state: string; contexts: number };
const meter = (page: Page): Promise<Meter> => page.evaluate(() => (window as unknown as { soundMeter(): Meter }).soundMeter());

/** The loudest the output gets while it is watched. */
async function loudest(page: Page, forMs: number): Promise<number> {
  let peak = 0;
  const until = Date.now() + forMs;
  while (Date.now() < until) {
    peak = Math.max(peak, (await meter(page)).peak);
    await page.waitForTimeout(40);
  }
  return peak;
}

test('music plays after the first press, effects are heard, and each can be switched off', async ({ page }) => {
  test.setTimeout(90_000);
  const problems = watchForProblems(page);
  await tapTheOutput(page);
  await page.goto('./#/settings');
  const sound = page.getByRole('group', { name: 'Âm thanh' });
  await expect(sound).toBeVisible();

  // Nothing is opened, let alone heard, before the player presses something.
  expect((await meter(page)).contexts).toBe(0);

  // Music off first, so that what is measured next is the effect alone.
  await sound.getByRole('checkbox', { name: 'Nhạc nền' }).uncheck();
  expect((await meter(page)).state).toBe('running');
  // The press itself started the tune; it fades out within a moment of being switched off.
  await page.waitForTimeout(1500);
  expect(await loudest(page, 700)).toBeLessThan(0.001);

  await sound.getByRole('button', { name: 'Nghe thử hiệu ứng' }).click();
  expect(await loudest(page, 900)).toBeGreaterThan(0.05);
  // It dies away again.
  await page.waitForTimeout(1500);
  expect(await loudest(page, 300)).toBeLessThan(0.01);

  // Effects off, music on: the tune alone.
  await sound.getByRole('checkbox', { name: 'Hiệu ứng âm thanh khi ra chiêu' }).uncheck();
  await sound.getByRole('checkbox', { name: 'Nhạc nền' }).check();
  const tune = await loudest(page, 2500);
  expect(tune).toBeGreaterThan(0.01);

  // Quieter when turned down.
  await sound.getByRole('slider', { name: 'Âm lượng nhạc nền' }).fill('10');
  await page.waitForTimeout(600);
  const quiet = await loudest(page, 2500);
  expect(quiet).toBeGreaterThan(0.001);
  expect(quiet).toBeLessThan(tune * 0.6);

  // Saved, and still so after a reload.
  await page.getByRole('button', { name: 'Lưu' }).click();
  await expect(page.getByTestId('settings-status')).toContainText('Đã lưu cài đặt');
  await page.reload();
  const again = page.getByRole('group', { name: 'Âm thanh' });
  await expect(again.getByRole('slider', { name: 'Âm lượng nhạc nền' })).toHaveValue('10');
  await expect(again.getByRole('checkbox', { name: 'Hiệu ứng âm thanh khi ra chiêu' })).not.toBeChecked();
  expect(problems).toEqual([]);
});

test('a move on the arena is heard when it sets off and when it lands', async ({ page }) => {
  test.setTimeout(90_000);
  const problems = watchForProblems(page);
  await tapTheOutput(page);
  // Effects only, so the music does not hide the gaps between them.
  await page.goto('./#/settings');
  await page.getByRole('checkbox', { name: 'Nhạc nền' }).uncheck();
  await page.getByRole('button', { name: 'Lưu' }).click();
  await expect(page.getByTestId('settings-status')).toContainText('Đã lưu cài đặt');

  await page.goto('./#/fighters');
  await page.getByRole('radio', { name: /Enma/ }).click();
  await expect(page.locator('[data-stage="ready"]')).toBeVisible({ timeout: 20_000 });
  const ultimate = page.getByRole('button', { name: 'Thử chiêu Hỏa Phượng' });
  await expect(ultimate).toBeEnabled({ timeout: 15_000 });
  expect(await loudest(page, 400)).toBeLessThan(0.001);

  await ultimate.click();
  // The build-up during the cut-in, then the blow itself about 1.7 s in, which is the loudest moment.
  const buildUp = await loudest(page, 1200);
  const blow = await loudest(page, 1200);
  expect(buildUp).toBeGreaterThan(0.01);
  expect(blow).toBeGreaterThan(0.1);
  expect(blow).toBeGreaterThan(buildUp);
  await expect(ultimate).toBeEnabled({ timeout: 15_000 });
  expect(problems).toEqual([]);
});
