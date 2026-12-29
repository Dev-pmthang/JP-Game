import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../..');
const template = (name: string): string => resolve(root, 'public/templates', name);

function watchForProblems(page: Page): string[] {
  const problems: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error' || message.type() === 'warning') problems.push(`console ${message.type()}: ${message.text()}`);
  });
  page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));
  return problems;
}

const fileInput = (page: Page) => page.locator('input[type="file"]');
const noOverflow = async (page: Page): Promise<void> =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);

test('every supported format is previewed in the browser, from the downloadable templates', async ({ page }, testInfo) => {
  test.setTimeout(90_000);
  const problems = watchForProblems(page);
  await page.goto('./#/packs/import');
  await expect(page.getByText('Trò chơi không bao giờ tự đoán đáp án.', { exact: false })).toBeVisible();

  const cases = [
    ['question-pack-template.csv', 'CSV', 'Dòng 4'],
    ['question-pack-template.xlsx', 'XLSX', 'Dòng 4'],
    ['question-pack-example.json', 'JSON', 'Bản ghi 3'],
    ['sample-questions.txt', 'TXT', 'Câu 3'],
    ['sample-questions.docx', 'DOCX', 'Câu 3'],
    ['sample-questions.pdf', 'PDF', 'Câu 3'],
  ] as const;

  for (const [name, format, lastLabel] of cases) {
    await fileInput(page).setInputFiles(template(name));
    await expect(page.getByTestId('import-file')).toHaveText(`Tệp: ${name} (${format})`, { timeout: 30_000 });
    await expect(page.getByTestId('import-summary')).toHaveText('2 dùng được · 1 chưa có đáp án · 0 có lỗi');

    // The third question has no answer in any template, and none is made up for it.
    const unanswered = page.getByRole('listitem', { name: lastLabel });
    await expect(unanswered).toHaveAttribute('data-status', 'needsReview');
    await expect(unanswered).toContainText('「水」の よみかたは どれですか。');
    await expect(unanswered).toContainText('みず');
    await expect(page.getByTestId('draft').nth(1)).toContainText('Đáp án: B');
    await expect(page.getByRole('alert')).toHaveCount(0);

    if (format === 'PDF') {
      await noOverflow(page);
      await page.screenshot({ path: testInfo.outputPath(`${testInfo.project.name}-1-preview-pdf.png`), fullPage: true });
    }
  }
  expect(problems).toEqual([]);
});

test('files that cannot be imported are explained', async ({ page }) => {
  const problems = watchForProblems(page);
  await page.goto('./#/packs/import');
  const alert = page.getByRole('alert');

  await fileInput(page).setInputFiles(resolve(root, 'tests/fixtures/import/scanned.pdf'));
  await expect(alert).toContainText('PDF này không có chữ chọn được: có vẻ là bản scan', { timeout: 30_000 });

  const ole = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
  await fileInput(page).setInputFiles({ name: 'đề cũ.doc', mimeType: 'application/msword', buffer: ole });
  await expect(alert).toContainText('Tệp Word kiểu cũ (.doc) không được hỗ trợ');

  await fileInput(page).setInputFiles({ name: 'ảnh.png', mimeType: 'image/png', buffer: Buffer.from('x') });
  await expect(alert).toContainText('Không hỗ trợ tệp ".png"');

  await fileInput(page).setInputFiles({ name: 'hỏng.docx', mimeType: 'application/zip', buffer: Buffer.from([0x50, 0x4b, 0x03, 0x04, 1, 2, 3, 4, 5]) });
  await expect(alert).toContainText('Không đọc được tệp');

  await expect(page.getByTestId('import-summary')).toHaveCount(0);
  // PDF.js reports the scanned and the broken file on the console as warnings of its own; nothing else may appear.
  expect(problems.filter((problem) => !/^console warning: Warning: /.test(problem))).toEqual([]);
});

test('an imported pack is corrected, saved, kept across a reload, played, exported and deleted', async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  const problems = watchForProblems(page);
  const shot = (name: string) => page.screenshot({ path: testInfo.outputPath(`${testInfo.project.name}-${name}.png`), fullPage: true });

  const csv = [
    'id,question,answerA,answerB,answerC,answerD,correctAnswer,category',
    'e2e-1,「空」の よみかたは どれですか。,かわ,やま,うみ,そら,D,Kanji',
    'e2e-2,「海」の よみかたは どれですか。,かわ,やま,うみ,そら,,Kanji',
    'e2e-3,,かわ,やま,,そら,7,Kanji',
  ].join('\n');

  await page.goto('./#/packs/import');
  await fileInput(page).setInputFiles({ name: 'Bộ thử nghiệm.csv', mimeType: 'text/csv', buffer: Buffer.from(csv, 'utf8') });
  await expect(page.getByTestId('import-summary')).toHaveText('1 dùng được · 1 chưa có đáp án · 1 có lỗi');
  await expect(page.getByLabel(/^Mã bộ/)).toHaveValue('bo-thu-nghiem');

  const save = page.getByRole('button', { name: /^Lưu \d+ câu hỏi$/ });
  await expect(save).toBeDisabled();
  await shot('2-preview-with-problems');

  // Remove the broken record; give the unanswered one its answer by hand.
  const broken = page.getByRole('listitem', { name: 'Dòng 4' });
  await expect(broken).toContainText('Đáp án phải là A, B, C hoặc D.');
  await broken.getByRole('button', { name: 'Bỏ câu này' }).click();
  const waiting = page.getByRole('listitem', { name: 'Dòng 3' });
  await waiting.getByRole('button', { name: 'Sửa' }).click();
  await waiting.getByLabel('Đáp án đúng').selectOption('C');
  await noOverflow(page);
  await shot('3-editing');
  await waiting.getByRole('button', { name: 'Xong' }).click();
  await expect(page.getByTestId('import-summary')).toHaveText('2 dùng được · 0 chưa có đáp án · 0 có lỗi');

  await save.click();
  await expect(page.getByTestId('import-done')).toContainText('"Bộ thử nghiệm": 2 câu dùng được ngay.');

  // Still there after a reload.
  await page.goto('./#/packs');
  await page.reload();
  const own = page.locator('[data-pack-id="bo-thu-nghiem"]');
  await expect(own).toContainText('Cấp độ N5 · 2 câu dùng được');
  await expect(own).toContainText('Nguồn: Bộ thử nghiệm.csv');
  await noOverflow(page);
  await shot('4-packs');

  // Switch the included pack off: battles now use only the imported questions.
  await page.locator('[data-pack-id="pack_n5_starter"]').getByRole('checkbox').uncheck();
  await page.goto('./#/select');
  const groups = page.getByRole('radiogroup');
  await groups.nth(0).getByRole('radio', { name: /Akari/ }).click();
  await expect(groups.nth(0).getByRole('radio', { name: /Akari/ })).toContainText('Bộ thử nghiệm (2 câu hỏi)');
  await groups.nth(1).getByRole('radio', { name: /Ren/ }).click();
  await page.getByRole('button', { name: 'Vào sân đấu' }).click();
  await expect(page.getByTestId('battle')).toHaveAttribute('data-battle-state', 'questionActive', { timeout: 20_000 });
  const asked = await page.getByTestId('question-text').getAttribute('data-question-id');
  expect(['e2e-1', 'e2e-2']).toContain(asked);
  await page.locator(`button[data-answer-id="${asked === 'e2e-1' ? 'D' : 'C'}"]`).click();
  await expect(page.getByTestId('feedback')).toHaveAttribute('data-outcome', 'correct');

  // Export as a spreadsheet and import the exported file again: nothing is lost.
  await page.goto('./#/packs');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Xuất "Bộ thử nghiệm" dạng XLSX' }).click(),
  ]);
  expect(download.suggestedFilename()).toBe('bo-thu-nghiem.xlsx');
  const exported = readFileSync(await download.path());
  await page.goto('./#/packs/import');
  await fileInput(page).setInputFiles({ name: 'bo-thu-nghiem.xlsx', mimeType: 'application/octet-stream', buffer: exported });
  await expect(page.getByTestId('import-summary')).toHaveText('2 dùng được · 0 chưa có đáp án · 0 có lỗi');
  await expect(page.getByText('Bộ "Bộ thử nghiệm" đã có và sẽ được thay bằng nội dung này.')).toBeVisible();
  await expect(page.getByRole('listitem', { name: 'Dòng 3' })).toContainText('Đáp án: C');

  // A template downloads from the page.
  await page.goto('./#/packs');
  const [templateFile] = await Promise.all([page.waitForEvent('download'), page.getByRole('link', { name: 'Mẫu CSV' }).click()]);
  expect(templateFile.suggestedFilename()).toBe('question-pack-template.csv');
  expect(readFileSync(await templateFile.path(), 'utf8')).toContain('correctAnswer');

  // Delete it: the game goes back to the included questions.
  await own.getByRole('button', { name: 'Xóa bộ này' }).click();
  await own.getByRole('button', { name: 'Xóa thật' }).click();
  await expect(page.getByText('Bạn chưa thêm bộ câu hỏi nào.')).toBeVisible();
  await expect(page.getByText('Các bộ đang bật không có câu hỏi nào dùng được', { exact: false })).toBeVisible();
  await page.reload();
  await expect(page.getByText('Bạn chưa thêm bộ câu hỏi nào.')).toBeVisible();

  expect(problems).toEqual([]);
});
