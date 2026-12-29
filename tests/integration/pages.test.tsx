// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ContentProvider } from '../../src/app/providers/ContentProvider';
import { AppRoutes } from '../../src/app/router/AppRoutes';
import type { ContentRepository } from '../../src/application/ports/ContentRepository';
import { useAppStore } from '../../src/application/store/appStore';
import { StaticContentRepository } from '../../src/infrastructure/repositories/StaticContentRepository';

// Phaser needs a real canvas, which jsdom does not provide. The stage itself is
// covered by the Playwright tests; here it is replaced by a marker element.
vi.mock('../../src/game/PhaserStage', () => ({
  PhaserStage: ({ label }: { label: string }) => <div role="img" aria-label={label} />,
}));

const publicDir = resolve(import.meta.dirname, '../../public');
const bundled: ContentRepository = new StaticContentRepository('./', async (url) => ({
  ok: true,
  status: 200,
  json: async () => JSON.parse(readFileSync(resolve(publicDir, url.replace(/^\.\//, '')), 'utf8')) as unknown,
}));

function renderApp(path = '/', repository: ContentRepository = bundled) {
  return render(
    <ContentProvider repository={repository}>
      <MemoryRouter initialEntries={[path]}>
        <AppRoutes />
      </MemoryRouter>
    </ContentProvider>,
  );
}

beforeEach(() => {
  localStorage.clear();
  useAppStore.setState({ language: 'vi', selection: { playerId: null, opponentId: null } });
});
afterEach(cleanup);

describe('main menu', () => {
  it('renders in Vietnamese by default, with the Japanese title marked as Japanese', async () => {
    renderApp();
    expect(await screen.findByRole('link', { name: 'Bắt đầu trận đấu' })).toBeTruthy();
    const title = screen.getByText('日本語クイズバトル');
    expect(title.getAttribute('lang')).toBe('ja');
    expect(screen.getByText('24 câu hỏi N5 · 2 đấu sĩ')).toBeTruthy();
  });

  it('switches to English and back, and remembers the choice', async () => {
    renderApp();
    fireEvent.click(await screen.findByRole('button', { name: 'English' }));
    expect(screen.getByRole('link', { name: 'Start battle' })).toBeTruthy();
    expect(screen.getByText('日本語クイズバトル')).toBeTruthy();
    expect(localStorage.getItem('jqb.preferences')).toContain('"language":"en"');

    fireEvent.click(screen.getByRole('button', { name: 'Tiếng Việt' }));
    expect(screen.getByRole('link', { name: 'Bắt đầu trận đấu' })).toBeTruthy();
  });

  it('offers only entries that work', async () => {
    renderApp();
    await screen.findByRole('link', { name: 'Bắt đầu trận đấu' });
    const links = screen.getAllByRole('link').map((link) => link.getAttribute('href'));
    expect(links).toEqual(['/select', '/about']);
  });
});

describe('fighter selection', () => {
  it('keeps the start button disabled until both fighters are chosen, then opens the arena', async () => {
    renderApp('/select');
    const start = (await screen.findByRole('button', { name: 'Vào sân đấu' })) as HTMLButtonElement;
    expect(start.disabled).toBe(true);
    expect(screen.getByText('Hãy chọn đấu sĩ của bạn và đối thủ.')).toBeTruthy();

    const [playerGroup, opponentGroup] = screen.getAllByRole('radiogroup') as [HTMLElement, HTMLElement];
    const akari = within(playerGroup).getByRole('radio', { name: /Akari/ });
    fireEvent.click(akari);
    expect(akari.getAttribute('aria-checked')).toBe('true');
    expect(within(playerGroup).getByRole('radio', { name: /Ren/ }).getAttribute('aria-checked')).toBe('false');
    expect(start.disabled).toBe(true);

    fireEvent.click(within(opponentGroup).getByRole('radio', { name: /Ren/ }));
    expect(start.disabled).toBe(false);

    fireEvent.click(start);
    expect(await screen.findByRole('img', { name: 'Sân đấu: Akari đối đầu Ren' })).toBeTruthy();
    expect(screen.getByTestId('player-name').textContent).toBe('Akari');
    expect(screen.getByTestId('opponent-name').textContent).toBe('Ren');
  });

  it('shows each fighter with name, level, stats and a Japanese skill name with furigana', async () => {
    renderApp('/select');
    const [playerGroup] = (await screen.findAllByRole('radiogroup')) as [HTMLElement];
    const ren = within(playerGroup).getByRole('radio', { name: /Ren/ });
    expect(ren.textContent).toContain('N5');
    expect(ren.textContent).toContain('×1.1');
    expect(ren.textContent).toContain('×0.95');
    expect(ren.textContent).toContain('24 câu hỏi');
    expect(ren.querySelector('ruby')?.textContent).toContain('かみなり');
  });
});

describe('arena', () => {
  it('asks for a selection instead of opening without fighters', async () => {
    renderApp('/battle');
    expect(await screen.findByText('Chưa chọn đấu sĩ')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Đến màn chọn đấu sĩ' }).getAttribute('href')).toBe('/select');
  });

  it('previews questions with furigana, four choices and a translation, without revealing the answer', async () => {
    useAppStore.setState({ selection: { playerId: 'akari', opponentId: 'ren' } });
    renderApp('/battle');

    const question = await screen.findByTestId('question-text');
    expect(question.querySelector('[lang="ja"]')).toBeTruthy();
    expect([...question.querySelectorAll('rt')].map((rt) => rt.textContent)).toEqual(['わたし', 'まいにち', 'がっこう', 'い']);
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual(['Aに', 'Bを', 'Cで', 'Dが']);
    expect(screen.getByText('Tôi đi học mỗi ngày.')).toBeTruthy();
    expect(screen.queryByText(/に chỉ điểm đến/)).toBeNull();

    fireEvent.click(screen.getByRole('checkbox', { name: 'Hiện furigana' }));
    expect(question.querySelectorAll('rt')).toHaveLength(0);
    expect(question.textContent).toBe('私は毎日学校行きます。');

    fireEvent.click(screen.getByRole('button', { name: 'Câu khác' }));
    expect(screen.getByText('Câu 2 / 24')).toBeTruthy();
    expect(screen.getByTestId('question-text').textContent).toContain('図書館');
  });

  it('keeps Japanese text unchanged when the interface language changes', async () => {
    useAppStore.setState({ selection: { playerId: 'akari', opponentId: 'ren' } });
    renderApp('/battle');
    const before = (await screen.findByTestId('question-text')).textContent;
    fireEvent.click(screen.getByRole('button', { name: 'English' }));
    expect(screen.getByText('Question preview')).toBeTruthy();
    expect(screen.getByText('I go to school every day.')).toBeTruthy();
    expect(screen.getByTestId('question-text').textContent).toBe(before);
  });
});

describe('content loading', () => {
  it('shows the error and recovers on retry', async () => {
    const errorLog = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    let calls = 0;
    const flaky: ContentRepository = {
      loadContent: () => (calls++ === 0 ? Promise.reject(new Error('Could not load data/manifest.json: HTTP 500')) : bundled.loadContent()),
    };
    renderApp('/', flaky);

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Không tải được dữ liệu trò chơi');
    expect(alert.textContent).toContain('HTTP 500');

    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByRole('link', { name: 'Bắt đầu trận đấu' })).toBeTruthy();
    errorLog.mockRestore();
  });

  it('shows a page-not-found screen with a way back', async () => {
    renderApp('/nowhere');
    expect(await screen.findByText('Không tìm thấy trang')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Về menu chính' }).getAttribute('href')).toBe('/');
  });
});
