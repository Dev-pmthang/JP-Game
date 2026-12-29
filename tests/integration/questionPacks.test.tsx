// @vitest-environment jsdom
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AppStorage } from '../../src/application/ports/Storage';
import { useAppStore } from '../../src/application/store/appStore';
import { downloadFile } from '../../src/components/common/download';
import { QuestionSetSchema, type QuestionSet } from '../../src/core/schemas/question';
import { PREVIEW_PAGE_SIZE } from '../../src/pages/ImportPage';
import { makeDocx } from '../helpers/docx';
import { fromDisk } from '../helpers/questionFiles';
import { manualClock, renderApp, resetApp, workingStorage, type ManualClock } from './helpers/app';

// Phaser needs a real canvas. Here the stage only has to report that it is ready.
vi.mock('../../src/game/BattleStage', async () => {
  const { useEffect } = await import('react');
  return {
    BattleStage: (props: { label: string; onStatusChange?: (status: string, handle: unknown) => void }) => {
      useEffect(() => {
        props.onStatusChange?.('ready', { handleEvent: () => undefined, destroy: () => undefined });
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, []);
      return <div role="img" aria-label={props.label} />;
    },
  };
});

// A real download would make jsdom try to navigate.
vi.mock('../../src/components/common/download', () => ({ downloadFile: vi.fn(), downloadText: vi.fn() }));

const HEADER = 'id,question,answerA,answerB,answerC,answerD,correctAnswer';
const MIXED = `${HEADER}
q1,「山」の よみかたは？,かわ,やま,うみ,そら,B
q2,「川」の よみかたは？,かわ,やま,うみ,そら,A
q3,「海」の よみかたは？,かわ,やま,うみ,そら,
q4,,かわ,やま,,そら,X
`;

let clock: ManualClock;
let storage: AppStorage;

beforeEach(() => {
  resetApp();
  clock = manualClock();
  storage = workingStorage();
  vi.mocked(downloadFile).mockClear();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const open = (path: string) => renderApp({ path, clock, storage });
const file = (name: string, content: string | Uint8Array): File => new File([content as BlobPart], name);

async function choose(picked: File): Promise<void> {
  const input = (await screen.findByLabelText('Chọn tệp câu hỏi')) as HTMLInputElement;
  fireEvent.change(input, { target: { files: [picked] } });
}
const summary = async (): Promise<string> => (await screen.findByTestId('import-summary')).textContent ?? '';
const cards = (): HTMLElement[] => screen.getAllByTestId('draft');
const card = (label: string): HTMLElement => screen.getByRole('listitem', { name: label });
const saveButton = (): HTMLButtonElement => screen.getByRole('button', { name: /^Lưu \d+ câu hỏi$/ }) as HTMLButtonElement;
const stored = async (): Promise<QuestionSet[]> => storage.questionPacks.list();

function ownPack(overrides: Partial<QuestionSet> = {}): QuestionSet {
  return QuestionSetSchema.parse({
    schemaVersion: 1,
    id: 'mine',
    name: 'Bộ của tôi',
    level: 'N4',
    source: 'mine.csv',
    createdAt: '2026-12-01T00:00:00.000Z',
    questions: [
      { id: 'mine-1', level: 'N4', category: 'kanji', question: '「空」の よみかたは？', answers: ['かわ', 'やま', 'うみ', 'そら'].map((text, index) => ({ id: 'ABCD'[index], text })), correctAnswer: 'D' },
      { id: 'mine-2', level: 'N4', category: 'kanji', question: '「海」の よみかたは？', answers: ['かわ', 'やま', 'うみ', 'そら'].map((text, index) => ({ id: 'ABCD'[index], text })), status: 'needs_review', reviewNotes: ['noAnswerKey'] },
    ],
    ...overrides,
  });
}

describe('the question packs page', () => {
  it('is reached from the menu and lists the included pack, the templates and where data is kept', async () => {
    open('/');
    fireEvent.click(await screen.findByRole('link', { name: 'Bộ câu hỏi' }));

    expect(await screen.findByRole('heading', { name: 'Bộ câu hỏi' })).toBeTruthy();
    expect(screen.getByText(/Dữ liệu chỉ được lưu trong trình duyệt này/)).toBeTruthy();
    expect(screen.getByText('Bạn chưa thêm bộ câu hỏi nào.')).toBeTruthy();
    const bundled = document.querySelector('[data-pack-id="pack_n5_starter"]') as HTMLElement;
    expect(within(bundled).getByText('Cấp độ N5 · 24 câu dùng được')).toBeTruthy();
    expect(within(bundled).queryByText('Xóa bộ này')).toBeNull();

    const templates = screen.getAllByRole('link').filter((link) => link.hasAttribute('download'));
    expect(templates.map((link) => link.getAttribute('download'))).toEqual([
      'question-pack-template.csv',
      'question-pack-template.xlsx',
      'question-pack-example.json',
      'sample-questions.txt',
      'sample-questions.docx',
      'sample-questions.pdf',
    ]);
    expect(screen.getByRole('link', { name: 'Nhập từ tệp' }).getAttribute('href')).toBe('/packs/import');
  });

  it("shows the player's own packs with their counts, and deletes one only after a second confirmation", async () => {
    await storage.questionPacks.save(ownPack());
    open('/packs');

    const own = (await screen.findByText('Bộ của tôi')).closest('li') as HTMLElement;
    expect(within(own).getByText('Cấp độ N4 · 1 câu dùng được · 1 câu chưa có đáp án')).toBeTruthy();
    expect(within(own).getByText('Nguồn: mine.csv')).toBeTruthy();

    fireEvent.click(within(own).getByRole('button', { name: 'Xóa bộ này' }));
    expect(await stored()).toHaveLength(1);
    fireEvent.click(within(own).getByRole('button', { name: 'Giữ lại' }));
    fireEvent.click(within(own).getByRole('button', { name: 'Xóa bộ này' }));
    fireEvent.click(within(own).getByRole('button', { name: 'Xóa thật' }));

    expect(await screen.findByText('Bạn chưa thêm bộ câu hỏi nào.')).toBeTruthy();
    expect(await stored()).toEqual([]);
  });

  it('keeps the pack and says so when deleting fails', async () => {
    await storage.questionPacks.save(ownPack());
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    storage.questionPacks.remove = () => Promise.reject(new Error('disk full'));
    open('/packs');
    fireEvent.click(await screen.findByRole('button', { name: 'Xóa bộ này' }));
    fireEvent.click(screen.getByRole('button', { name: 'Xóa thật' }));
    expect((await screen.findByRole('alert')).textContent).toBe('Không xóa được bộ câu hỏi.');
    expect(screen.getByText('Bộ của tôi')).toBeTruthy();
  });

  it('exports a pack in each format', async () => {
    open('/packs');
    for (const [label, name] of [['JSON', 'pack_n5_starter.json'], ['CSV', 'pack_n5_starter.csv'], ['XLSX', 'pack_n5_starter.xlsx']] as const) {
      vi.mocked(downloadFile).mockClear();
      fireEvent.click(await screen.findByRole('button', { name: `Xuất "N5 Khởi đầu" dạng ${label}` }));
      await waitFor(() => expect(downloadFile).toHaveBeenCalledTimes(1));
      expect(vi.mocked(downloadFile).mock.calls[0]?.[0]).toBe(name);
    }
    // The last one was the spreadsheet: binary data, not text.
    expect(vi.mocked(downloadFile).mock.calls[0]?.[1]).toBeInstanceOf(Uint8Array);
  });

  it('will not switch off the last pack that has usable questions', async () => {
    await storage.questionPacks.save(ownPack());
    open('/packs');
    const bundledSwitch = within((await screen.findByText('N5 Khởi đầu')).closest('li') as HTMLElement).getByRole('checkbox') as HTMLInputElement;
    const ownSwitch = within(screen.getByText('Bộ của tôi').closest('li') as HTMLElement).getByRole('checkbox') as HTMLInputElement;
    expect([bundledSwitch.checked, ownSwitch.checked]).toEqual([true, true]);

    // The page lists a saved pack a moment before it counts its questions; until then the click is refused.
    await waitFor(() => {
      if (bundledSwitch.checked) fireEvent.click(bundledSwitch);
      expect(bundledSwitch.checked).toBe(false);
    });
    expect(useAppStore.getState().disabledPackIds).toEqual(['pack_n5_starter']);

    fireEvent.click(ownSwitch);
    expect(ownSwitch.checked).toBe(true);
    expect(screen.getByRole('alert').textContent).toBe('Phải còn ít nhất một bộ đang bật có câu hỏi dùng được. Hãy bật một bộ khác trước.');

    fireEvent.click(bundledSwitch);
    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.click(ownSwitch);
    expect(ownSwitch.checked).toBe(false);
  });

  it('falls back to the included packs, and says so, if nothing usable is switched on', async () => {
    useAppStore.setState({ disabledPackIds: ['pack_n5_starter'] });
    open('/packs');
    expect((await screen.findByText('Các bộ đang bật không có câu hỏi nào dùng được, nên trò chơi đang dùng các bộ có sẵn.')).getAttribute('role')).toBe('status');
    cleanup();

    open('/select');
    expect((await screen.findAllByText(/24 câu hỏi/)).length).toBeGreaterThan(0);
  });
});

describe('importing a file', () => {
  it('explains the formats and that answers are never guessed, before any file is chosen', async () => {
    open('/packs/import');
    expect(await screen.findByText(/Không hỗ trợ: PDF scan/)).toBeTruthy();
    expect(screen.getByText(/Trò chơi không bao giờ tự đoán đáp án/)).toBeTruthy();
    expect((screen.getByLabelText('Chọn tệp câu hỏi') as HTMLInputElement).accept).toBe('.json,.csv,.xlsx,.docx,.pdf,.txt');
    expect(await stored()).toEqual([]);
  });

  it('previews a partially valid file: counts, the problems of each record, and no saving while a record is invalid', async () => {
    open('/packs/import');
    await choose(file('Đề kanji N5.csv', MIXED));

    expect(await summary()).toBe('2 dùng được · 1 chưa có đáp án · 1 có lỗi');
    expect(screen.getByTestId('import-file').textContent).toBe('Tệp: Đề kanji N5.csv (CSV)');
    expect((screen.getByLabelText(/^Mã bộ/) as HTMLInputElement).value).toBe('de-kanji-n5');
    expect((screen.getByLabelText('Tên bộ') as HTMLInputElement).value).toBe('Đề kanji N5');
    expect(cards().map((item) => item.getAttribute('data-status'))).toEqual(['ready', 'ready', 'needsReview', 'invalid']);

    expect(within(card('Dòng 2')).getByText('Đáp án: B')).toBeTruthy();
    expect(within(card('Dòng 4')).getAllByText('Tệp nguồn không ghi đáp án.').length).toBeGreaterThan(0);
    const broken = card('Dòng 5');
    expect(within(broken).getByText('Thiếu nội dung câu hỏi.')).toBeTruthy();
    expect(within(broken).getByText('Lựa chọn C: Thiếu lựa chọn.')).toBeTruthy();
    expect(within(broken).getByText('Đáp án phải là A, B, C hoặc D.')).toBeTruthy();

    expect(saveButton().disabled).toBe(true);
    expect(screen.getByText('Hãy sửa hoặc bỏ các câu có lỗi trước khi lưu.')).toBeTruthy();
    expect(await stored()).toEqual([]);
  });

  it('lets the player correct an invalid record and add a missing answer, then saves and reports', async () => {
    open('/packs/import');
    await choose(file('kanji.csv', MIXED));
    await summary();

    // Correct the broken record.
    const broken = card('Dòng 5');
    fireEvent.click(within(broken).getByRole('button', { name: 'Sửa' }));
    fireEvent.change(within(broken).getByLabelText('Câu hỏi'), { target: { value: '「空」の よみかたは？' } });
    fireEvent.change(within(broken).getByLabelText('Lựa chọn C'), { target: { value: 'うみ' } });
    expect((within(broken).getByLabelText('Đáp án đúng') as HTMLSelectElement).value).toBe('X');
    fireEvent.change(within(broken).getByLabelText('Đáp án đúng'), { target: { value: 'D' } });
    fireEvent.click(within(broken).getByRole('button', { name: 'Xong' }));
    expect(await summary()).toBe('3 dùng được · 1 chưa có đáp án · 0 có lỗi');
    expect(saveButton().disabled).toBe(false);

    // Give the unanswered record its answer: only the player can do that.
    const waiting = card('Dòng 4');
    fireEvent.click(within(waiting).getByRole('button', { name: 'Sửa' }));
    fireEvent.change(within(waiting).getByLabelText('Đáp án đúng'), { target: { value: 'C' } });
    expect(await summary()).toBe('4 dùng được · 0 chưa có đáp án · 0 có lỗi');

    fireEvent.change(screen.getByLabelText('Tên bộ'), { target: { value: 'Kanji thiên nhiên' } });
    fireEvent.change(screen.getByLabelText(/^Cấp độ của bộ/), { target: { value: 'N4' } });
    fireEvent.change(screen.getByLabelText(/^Loại mặc định/), { target: { value: 'kanji' } });
    fireEvent.click(saveButton());

    const done = await screen.findByTestId('import-done');
    expect(within(done).getByText('"Kanji thiên nhiên": 4 câu dùng được ngay.')).toBeTruthy();

    const [pack] = await stored();
    expect(pack).toMatchObject({ id: 'kanji', name: 'Kanji thiên nhiên', level: 'N4', source: 'kanji.csv' });
    expect(pack?.questions.map((question) => [question.id, question.correctAnswer, question.status, question.level, question.category])).toEqual([
      ['q1', 'B', 'ready', 'N4', 'kanji'],
      ['q2', 'A', 'ready', 'N4', 'kanji'],
      ['q3', 'C', 'ready', 'N4', 'kanji'],
      ['q4', 'D', 'ready', 'N4', 'kanji'],
    ]);
    expect(QuestionSetSchema.safeParse(pack).success).toBe(true);

    fireEvent.click(within(done).getByRole('link', { name: 'Xem các bộ câu hỏi' }));
    expect(await screen.findByText('Cấp độ N4 · 4 câu dùng được')).toBeTruthy();
  });

  it('lets the player remove a record, or all invalid records at once', async () => {
    open('/packs/import');
    await choose(file('kanji.csv', MIXED));
    await summary();

    fireEvent.click(within(card('Dòng 2')).getByRole('button', { name: 'Bỏ câu này' }));
    expect(await summary()).toBe('1 dùng được · 1 chưa có đáp án · 1 có lỗi');

    fireEvent.click(screen.getByRole('button', { name: 'Bỏ 1 câu có lỗi' }));
    expect(await summary()).toBe('1 dùng được · 1 chưa có đáp án · 0 có lỗi');
    expect(screen.queryByRole('button', { name: /^Bỏ \d+ câu có lỗi$/ })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Lưu 2 câu hỏi' }));
    const done = await screen.findByTestId('import-done');
    expect(within(done).getByText('"kanji": 1 câu dùng được ngay, 1 câu chưa có đáp án.')).toBeTruthy();
    expect(within(done).getByText(/Các câu chưa có đáp án không xuất hiện trong trận đấu/)).toBeTruthy();

    const [pack] = await stored();
    expect(pack?.questions.map((question) => [question.id, question.status, question.correctAnswer, question.reviewNotes])).toEqual([
      ['q2', 'ready', 'A', []],
      ['q3', 'needs_review', undefined, ['noAnswerKey']],
    ]);
  });

  it('never fills in an answer: a document without answers is saved unplayable, and battles do not use it', async () => {
    open('/packs/import');
    const bytes = await makeDocx(['1. 「山」の よみかたは？', 'A. かわ', { text: 'B. やま', bold: true }, 'C. うみ', 'D. そら', '2. 「川」の よみかたは？', 'A. かわ　B. やま　C. うみ　D. そら']);
    await choose(file('không đáp án.docx', bytes));

    expect(await summary()).toBe('0 dùng được · 2 chưa có đáp án · 0 có lỗi');
    expect(screen.getByText('Câu hỏi được tách từ văn bản tự do. Hãy kiểm tra từng câu trước khi lưu.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Lưu 2 câu hỏi' }));
    await screen.findByTestId('import-done');

    const [pack] = await stored();
    expect(pack?.questions.every((question) => question.correctAnswer === undefined && question.status === 'needs_review')).toBe(true);
    cleanup();

    open('/select');
    expect((await screen.findAllByText(/\(24 câu hỏi\)/)).length).toBeGreaterThan(0);
  });

  it('holds a record with more than four choices until the extra ones are dealt with', async () => {
    open('/packs/import');
    await choose(file('five.txt', '1. q\nA. a\nB. b\nC. c\nD. d\nE. e\nĐáp án: B\n'));
    expect(await summary()).toBe('0 dùng được · 0 chưa có đáp án · 1 có lỗi');

    const record = card('Câu 1');
    expect(within(record).getByText('Có hơn bốn lựa chọn.')).toBeTruthy();
    expect(within(record).getByText('Lựa chọn thừa: e')).toBeTruthy();
    fireEvent.click(within(record).getByRole('button', { name: 'Sửa' }));
    fireEvent.click(within(record).getByRole('button', { name: 'Bỏ các lựa chọn thừa' }));
    expect(await summary()).toBe('1 dùng được · 0 chưa có đáp án · 0 có lỗi');
  });

  it('flags duplicate question IDs, and points out an ID that another pack uses', async () => {
    open('/packs/import');
    await choose(file('dup.csv', `${HEADER}\nsame,q1,a,b,c,d,A\nsame,q2,a,b,c,d,A\nN5_G01,q3,a,b,c,d,A\n`));
    expect(await summary()).toBe('1 dùng được · 0 chưa có đáp án · 2 có lỗi');
    expect(within(card('Dòng 2')).getByText('Mã này bị trùng với một câu khác trong tệp.')).toBeTruthy();
    expect(within(card('Dòng 3')).getByText('Mã này bị trùng với một câu khác trong tệp.')).toBeTruthy();
    expect(within(card('Dòng 4')).getByText(/Mã này đã có trong bộ "N5 Khởi đầu"/)).toBeTruthy();

    fireEvent.click(within(card('Dòng 3')).getByRole('button', { name: 'Sửa' }));
    fireEvent.change(within(card('Dòng 3')).getByLabelText(/^Mã câu hỏi/), { target: { value: '' } });
    expect(await summary()).toBe('3 dùng được · 0 chưa có đáp án · 0 có lỗi');
    expect(within(card('Dòng 3')).getByText('Mã tự tạo: dup-001')).toBeTruthy();
  });

  it('checks the pack details: an ID of an included pack, a malformed ID, a missing name', async () => {
    open('/packs/import');
    await choose(file('ok.csv', `${HEADER}\nq1,q,a,b,c,d,A\n`));
    await summary();
    expect(saveButton().disabled).toBe(false);

    fireEvent.change(screen.getByLabelText(/^Mã bộ/), { target: { value: 'pack_n5_starter' } });
    expect(screen.getByTestId('pack-issues').textContent).toBe('Mã này thuộc về một bộ có sẵn trong trò chơi. Hãy chọn mã khác.');
    expect(saveButton().disabled).toBe(true);

    fireEvent.change(screen.getByLabelText(/^Mã bộ/), { target: { value: 'bộ của tôi' } });
    fireEvent.change(screen.getByLabelText('Tên bộ'), { target: { value: '  ' } });
    expect(screen.getByTestId('pack-issues').textContent).toBe('Mã bộ chỉ gồm chữ không dấu, số, gạch ngang và gạch dưới.Hãy đặt tên cho bộ câu hỏi.');

    fireEvent.change(screen.getByLabelText(/^Mã bộ/), { target: { value: 'bo-cua-toi' } });
    fireEvent.change(screen.getByLabelText('Tên bộ'), { target: { value: 'Bộ của tôi' } });
    expect(screen.queryByTestId('pack-issues')).toBeNull();
    expect(saveButton().disabled).toBe(false);
  });

  it('warns before replacing a pack with the same ID, and keeps when it was first created', async () => {
    await storage.questionPacks.save(ownPack());
    open('/packs/import');
    await choose(file('mine.csv', `${HEADER}\nnew-1,q,a,b,c,d,A\n`));
    await summary();
    expect(screen.getByText('Bộ "Bộ của tôi" đã có và sẽ được thay bằng nội dung này.')).toBeTruthy();

    fireEvent.click(saveButton());
    await screen.findByTestId('import-done');
    const packs = await stored();
    expect(packs).toHaveLength(1);
    expect(packs[0]?.questions.map((question) => question.id)).toEqual(['new-1']);
    expect(packs[0]?.createdAt).toBe('2026-12-01T00:00:00.000Z');
  });

  it('keeps the preview and says so when saving fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    storage.questionPacks.save = () => Promise.reject(new Error('quota exceeded'));
    open('/packs/import');
    await choose(file('ok.csv', `${HEADER}\nq1,q,a,b,c,d,A\n`));
    await summary();
    fireEvent.click(saveButton());
    expect((await screen.findByRole('alert')).textContent).toBe('Không lưu được. Bộ câu hỏi chưa được lưu.');
    expect(screen.queryByTestId('import-done')).toBeNull();
    expect(cards()).toHaveLength(1);
  });

  it.each([
    ['đề cũ.doc', new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 1, 2, 3]), /Tệp Word kiểu cũ \(\.doc\) không được hỗ trợ/],
    ['bảng cũ.xls', new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 1, 2, 3]), /Tệp Excel kiểu cũ \(\.xls\) không được hỗ trợ/],
    ['ảnh.png', 'not a picture', /Không hỗ trợ tệp "\.png"/],
    ['đổi tên.pdf', 'just text', /Nội dung tệp không phải là "\.pdf"/],
    ['trống.csv', '', /Tệp trống\./],
    ['khác.csv', 'name,score\nAn,10\n', /Bảng thiếu cột bắt buộc: question, answerA, answerB, answerC, answerD/],
    ['hỏng.json', '{ "questions": [', /Không đọc được tệp/],
    ['văn bản.txt', 'Không có câu hỏi nào ở đây.', /Không tìm thấy câu hỏi nào trong tệp\./],
  ] as const)('explains why %s cannot be imported, and stays ready for another file', async (name, content, message) => {
    open('/packs/import');
    await choose(file(name, content));
    expect((await screen.findByRole('alert')).textContent).toMatch(message);
    expect(screen.queryByTestId('import-summary')).toBeNull();

    await choose(file('ok.csv', `${HEADER}\nq1,q,a,b,c,d,A\n`));
    expect(await summary()).toBe('1 dùng được · 0 chưa có đáp án · 0 có lỗi');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('explains that a scanned PDF cannot be read, and reads a PDF that has text', async () => {
    open('/packs/import');
    await choose(file('scan.pdf', fromDisk('tests/fixtures/import/scanned.pdf').bytes));
    expect((await screen.findByRole('alert')).textContent).toMatch(/PDF này không có chữ chọn được: có vẻ là bản scan/);

    await choose(file('mẫu.pdf', fromDisk('public/templates/sample-questions.pdf').bytes));
    expect(await summary()).toBe('2 dùng được · 1 chưa có đáp án · 0 có lỗi');
    expect(within(card('Câu 3')).getByText('「水」の よみかたは どれですか。')).toBeTruthy();
  });

  it('shows a long file a page at a time, and adds a new question at the end', async () => {
    const rows = Array.from({ length: PREVIEW_PAGE_SIZE * 2 + 5 }, (_, index) => `q${index + 1},question ${index + 1},a,b,c,d,A`).join('\n');
    open('/packs/import');
    await choose(file('long.csv', `${HEADER}\n${rows}\n`));
    await summary();

    expect(cards()).toHaveLength(PREVIEW_PAGE_SIZE);
    expect(screen.getByText('Trang 1 / 3')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Trang trước' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Trang sau' }));
    fireEvent.click(screen.getByRole('button', { name: 'Trang sau' }));
    expect(cards()).toHaveLength(5);
    expect((screen.getByRole('button', { name: 'Trang sau' }) as HTMLButtonElement).disabled).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Thêm câu hỏi' }));
    const added = card('Câu mới 1');
    expect(added.getAttribute('data-status')).toBe('invalid');
    expect(within(added).getByLabelText('Câu hỏi')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Hiển thị'), { target: { value: 'invalid' } });
    expect(cards()).toHaveLength(1);
  });
});

describe('editing a stored pack', () => {
  it('adds the missing answer to a question and saves the pack under the same ID', async () => {
    await storage.questionPacks.save(ownPack());
    open('/packs');
    fireEvent.click(await screen.findByRole('link', { name: 'Sửa câu hỏi' }));

    expect(await screen.findByRole('heading', { name: 'Sửa bộ câu hỏi' })).toBeTruthy();
    expect(await summary()).toBe('1 dùng được · 1 chưa có đáp án · 0 có lỗi');
    expect((screen.getByLabelText(/^Mã bộ/) as HTMLInputElement).readOnly).toBe(true);

    const waiting = card('Câu 2');
    fireEvent.click(within(waiting).getByRole('button', { name: 'Sửa' }));
    fireEvent.change(within(waiting).getByLabelText('Đáp án đúng'), { target: { value: 'C' } });
    fireEvent.click(screen.getByRole('button', { name: 'Lưu 2 câu hỏi' }));
    await screen.findByTestId('import-done');

    const [pack] = await stored();
    expect(pack).toMatchObject({ id: 'mine', name: 'Bộ của tôi', level: 'N4', source: 'mine.csv', createdAt: '2026-12-01T00:00:00.000Z' });
    expect(pack?.questions.map((question) => [question.id, question.correctAnswer, question.status])).toEqual([
      ['mine-1', 'D', 'ready'],
      ['mine-2', 'C', 'ready'],
    ]);
  });

  it('says so when the pack to edit does not exist', async () => {
    open('/packs/import?edit=nothing');
    expect((await screen.findByRole('alert')).textContent).toBe('Không tìm thấy bộ câu hỏi cần sửa.');
  });
});

describe('playing with imported packs', () => {
  const answerButtons = (): string[] => [...document.querySelectorAll('button[data-answer-id]')].map((button) => button.textContent ?? '');

  it('asks questions from an imported pack in battle once the included pack is switched off', async () => {
    await storage.questionPacks.save(ownPack());
    useAppStore.setState({ disabledPackIds: ['pack_n5_starter'], selection: { playerId: 'momo', opponentId: 'yuki' } });
    open('/battle');
    await waitFor(() => expect(screen.getByTestId('battle').getAttribute('data-battle-state')).toBe('preparing'));
    clock.advance(1500);

    // The pack has one playable question; the one without an answer is never asked.
    expect(screen.getByTestId('question-text').getAttribute('data-question-id')).toBe('mine-1');
    expect(answerButtons().join(' ')).toMatch(/そら/);
  });

  it('adds imported questions to the fighter summary and to practice', async () => {
    await storage.questionPacks.save(ownPack());
    open('/select');
    expect((await screen.findAllByText(/N5 Khởi đầu, Bộ của tôi \(25 câu hỏi\)/)).length).toBeGreaterThan(0);
    cleanup();

    useAppStore.setState({ disabledPackIds: ['pack_n5_starter'] });
    open('/practice');
    expect((await screen.findByTestId('practice-position')).textContent).toBe('Câu 1 / 1');
    expect(screen.getByTestId('question-text').getAttribute('data-question-id')).toBe('mine-1');
  });

  it('counts imported questions on the menu', async () => {
    await storage.questionPacks.save(ownPack());
    open('/');
    expect(await screen.findByText('26 câu hỏi · 22 đấu sĩ')).toBeTruthy();
  });
});
