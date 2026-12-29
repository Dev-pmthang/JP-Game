// @vitest-environment jsdom
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ContentRepository } from '../../src/application/ports/ContentRepository';
import { bundled, renderApp as renderWith, resetApp } from './helpers/app';

// Phaser needs a real canvas, which jsdom does not provide. The stage itself is
// covered by the Playwright tests; here it is replaced by a marker element.
// The battle itself is covered in battleFlow.test.tsx.
vi.mock('../../src/game/BattleStage', () => ({
  BattleStage: ({ label }: { label: string }) => <div role="img" aria-label={label} />,
}));

const renderApp = (path = '/', repository: ContentRepository = bundled) => renderWith({ path, repository });

beforeEach(resetApp);
afterEach(cleanup);

describe('main menu', () => {
  it('renders in Vietnamese by default, with the Japanese title marked as Japanese', async () => {
    renderApp();
    expect(await screen.findByRole('link', { name: 'Bắt đầu trận đấu' })).toBeTruthy();
    const title = screen.getByText('日本語クイズバトル');
    expect(title.getAttribute('lang')).toBe('ja');
    expect(screen.getByText('24 câu hỏi · 22 đấu sĩ')).toBeTruthy();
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
    expect(links).toEqual(['/select', '/versus', '/fighters', '/practice', '/review', '/progress', '/packs', '/settings', '/about']);
  });
});

describe('fighter selection', () => {
  it('keeps the start button disabled until both fighters are chosen, then opens the arena', async () => {
    renderApp('/select');
    const start = (await screen.findByRole('button', { name: 'Vào sân đấu' })) as HTMLButtonElement;
    expect(start.disabled).toBe(true);
    expect(screen.getByText('Hãy chọn đấu sĩ của bạn và đối thủ.')).toBeTruthy();

    const [playerGroup, opponentGroup] = screen.getAllByRole('radiogroup') as [HTMLElement, HTMLElement];
    const momo = within(playerGroup).getByRole('radio', { name: /Momo/ });
    fireEvent.click(momo);
    expect(momo.getAttribute('aria-checked')).toBe('true');
    expect(within(playerGroup).getByRole('radio', { name: /Yuki/ }).getAttribute('aria-checked')).toBe('false');
    expect(start.disabled).toBe(true);

    fireEvent.click(within(opponentGroup).getByRole('radio', { name: /Yuki/ }));
    expect(start.disabled).toBe(false);

    fireEvent.click(start);
    expect(await screen.findByRole('img', { name: 'Sân đấu: Momo đối đầu Yuki' })).toBeTruthy();
    expect(screen.getByTestId('player-name').textContent).toBe('Momo');
    expect(screen.getByTestId('opponent-name').textContent).toBe('Yuki');
  });

  it('shows the chosen fighters on a preview of the arena', async () => {
    renderApp('/select');
    const [playerGroup, opponentGroup] = (await screen.findAllByRole('radiogroup')) as [HTMLElement, HTMLElement];

    // Nothing chosen: both sides show a fighter and say that it is not chosen.
    expect(screen.getByRole('img', { name: 'Xem trước: Momo đấu với Yuki' })).toBeTruthy();
    expect(screen.getByTestId('preview-left').textContent).toContain('Chưa chọn');
    expect(screen.getByTestId('preview-right').textContent).toContain('Chưa chọn');

    fireEvent.click(within(playerGroup).getByRole('radio', { name: /Yuki/ }));
    expect(screen.getByTestId('preview-left').textContent).toContain('Yuki');
    expect(screen.getByTestId('preview-left').textContent).not.toContain('Chưa chọn');
    // The side still open shows the other fighter, not a mirror match.
    expect(screen.getByRole('img', { name: 'Xem trước: Yuki đấu với Momo' })).toBeTruthy();

    fireEvent.click(within(opponentGroup).getByRole('radio', { name: /Yuki/ }));
    expect(screen.getByRole('img', { name: 'Xem trước: Yuki đấu với Yuki' })).toBeTruthy();
    expect(screen.getByTestId('preview-right').textContent).not.toContain('Chưa chọn');
  });

  it('shows each fighter with name, level, stats and a Japanese skill name with furigana', async () => {
    renderApp('/select');
    const [playerGroup] = (await screen.findAllByRole('radiogroup')) as [HTMLElement];
    const yuki = within(playerGroup).getByRole('radio', { name: /Yuki/ });
    expect(yuki.textContent).toContain('N5');
    expect(yuki.textContent).toContain('×1.1');
    expect(yuki.textContent).toContain('×0.95');
    expect(yuki.textContent).toContain('24 câu hỏi');
    expect(yuki.querySelector('ruby')?.textContent).toContain('ほし');
  });
});

describe('arena', () => {
  it('asks for a selection instead of opening without fighters', async () => {
    renderApp('/battle');
    expect(await screen.findByText('Chưa chọn đấu sĩ')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Đến màn chọn đấu sĩ' }).getAttribute('href')).toBe('/select');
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
