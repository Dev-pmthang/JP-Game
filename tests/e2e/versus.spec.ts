import { expect, test, type Page } from '@playwright/test';

// Two browser windows play each other through the real PeerJS matchmaking
// service and a real WebRTC connection. That needs the internet and a service
// this project does not run, so the test only runs when asked for:
//
//   E2E_NETWORK=1 npx playwright test tests/e2e/versus.spec.ts --project=desktop
test.skip(!process.env.E2E_NETWORK, 'Needs the internet and the public PeerJS service. Set E2E_NETWORK=1 to run.');

const battle = (page: Page) => page.getByTestId('battle');
const questionId = (page: Page) => page.getByTestId('question-text').getAttribute('data-question-id');
const hpOf = async (page: Page, name: RegExp): Promise<number> =>
  Number(await page.getByRole('progressbar', { name }).getAttribute('aria-valuenow'));
const maxHpOf = async (page: Page, name: RegExp): Promise<number> =>
  Number(await page.getByRole('progressbar', { name }).getAttribute('aria-valuemax'));

test('two windows meet by room code and play a round against each other', async ({ browser }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'One run is enough load on a public service.');
  test.setTimeout(120_000);

  const hostContext = await browser.newContext();
  const guestContext = await browser.newContext();
  const host = await hostContext.newPage();
  const guest = await guestContext.newPage();
  const problems: string[] = [];
  for (const [name, page] of [['host', host], ['guest', guest]] as const) {
    page.on('pageerror', (error) => problems.push(`${name} pageerror: ${error.message}`));
    page.on('console', (message) => {
      if (message.type() === 'error') problems.push(`${name} console error: ${message.text()}`);
    });
  }

  // The host creates a room.
  await host.goto('./#/versus');
  await host.getByRole('radio', { name: /Akari/ }).click();
  await host.getByRole('button', { name: 'Tạo phòng' }).click();
  const code = (await host.getByTestId('room-code').textContent({ timeout: 30_000 })) ?? '';
  expect(code).toMatch(/^[A-Z2-9]{6}$/);

  // A wrong code is explained; the right one connects.
  await guest.goto('./#/versus');
  await guest.getByRole('radio', { name: /Ren/ }).click();
  const wrong = code.startsWith('Z') ? `Y${code.slice(1)}` : `Z${code.slice(1)}`;
  await guest.getByLabel('Mã phòng').fill(wrong);
  await guest.getByRole('button', { name: 'Vào phòng' }).click();
  await expect(guest.getByRole('alert')).toContainText('Không tìm thấy phòng có mã này', { timeout: 30_000 });

  await guest.getByLabel('Mã phòng').fill(code.toLowerCase());
  await guest.getByRole('button', { name: 'Vào phòng' }).click();

  // Both arrive in the arena and get the same question.
  await expect(battle(host)).toHaveAttribute('data-battle-state', 'questionActive', { timeout: 45_000 });
  await expect(battle(guest)).toHaveAttribute('data-battle-state', 'questionActive', { timeout: 45_000 });
  expect(await questionId(guest)).toBe(await questionId(host));
  await expect(host.getByText('Akari (Bạn)')).toBeVisible();
  await expect(guest.getByText('Ren (Bạn)')).toBeVisible();
  await host.screenshot({ path: testInfo.outputPath('versus-host.png') });
  await guest.screenshot({ path: testInfo.outputPath('versus-guest.png') });

  // The guest answers: its own screen shows the verdict, and HP changes on both screens the same way.
  await guest.keyboard.press('1');
  const feedback = guest.getByTestId('feedback');
  await expect(feedback).toHaveAttribute('data-outcome', /^(correct|incorrect)$/);
  const outcome = await feedback.getAttribute('data-outcome');
  const loser = outcome === 'correct' ? /Akari/ : /Ren/;
  const full = await maxHpOf(host, loser);
  await expect.poll(() => hpOf(host, loser)).toBeLessThan(full);
  await expect.poll(async () => hpOf(guest, loser)).toBe(await hpOf(host, loser));
  // The host has not answered, so it is still being asked.
  await expect(battle(host)).toHaveAttribute('data-battle-state', 'questionActive');
  await expect(host.getByTestId('feedback')).toHaveCount(0);

  // The host answers too; the round ends and the next question reaches both.
  await host.keyboard.press('2');
  await expect(host.getByTestId('feedback')).toBeVisible();
  await host.getByRole('button', { name: 'Tiếp tục' }).click();
  await guest.getByRole('button', { name: 'Tiếp tục' }).click();
  await expect(battle(host)).toHaveAttribute('data-battle-state', 'questionActive', { timeout: 20_000 });
  await expect(host.getByText('Câu 2', { exact: true })).toBeVisible({ timeout: 20_000 });
  await expect(guest.getByText('Câu 2', { exact: true })).toBeVisible({ timeout: 20_000 });
  expect(await questionId(guest)).toBe(await questionId(host));

  // The guest closes its window: the host is told.
  await guestContext.close();
  await expect(battle(host)).toHaveAttribute('data-versus-status', 'disconnected', { timeout: 30_000 });
  await expect(host.getByRole('alert')).toContainText('Đối thủ đã rời trận');

  expect(problems).toEqual([]);
  await hostContext.close();
});
