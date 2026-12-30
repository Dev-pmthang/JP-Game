// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ErrorBoundary } from '../../src/components/common/ErrorBoundary';
import { renderApp, resetApp } from './helpers/app';

vi.mock('../../src/game/BattleStage', () => ({
  BattleStage: (props: { label: string }) => <div role="img" aria-label={props.label} />,
}));

beforeEach(() => resetApp());
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('moving between pages', () => {
  it('names the browser tab after the page', async () => {
    renderApp();
    await screen.findByRole('link', { name: 'Bắt đầu trận đấu' });
    await waitFor(() => expect(document.title).toBe('日本語クイズバトル — Japanese Quiz Battle'));

    fireEvent.click(screen.getByRole('link', { name: 'Cài đặt' }));
    await waitFor(() => expect(document.title).toBe('Cài đặt — Japanese Quiz Battle'));

    fireEvent.click(screen.getByRole('button', { name: 'English' }));
    await waitFor(() => expect(document.title).toBe('Settings — Japanese Quiz Battle'));
  });

  it('moves focus to the heading of the page the player navigates to, but not on the first page of a visit', async () => {
    renderApp();
    await screen.findByRole('link', { name: 'Bắt đầu trận đấu' });
    expect(document.activeElement).toBe(document.body);

    fireEvent.click(screen.getByRole('link', { name: 'Giới thiệu' }));
    const heading = await screen.findByRole('heading', { level: 1, name: 'Giới thiệu' });
    // The page is loaded on demand, so its effects run a moment after it is in the document.
    await waitFor(() => expect(document.activeElement).toBe(heading));

    fireEvent.click(screen.getByRole('link', { name: /Quay lại/ }));
    await waitFor(() => expect(document.activeElement?.textContent).toBe('Japanese Quiz Battle'));
  });

  it('focuses the heading of a page that is loaded on demand, once it has arrived', async () => {
    renderApp();
    fireEvent.click(await screen.findByRole('link', { name: 'Bộ câu hỏi' }));
    const heading = await screen.findByRole('heading', { level: 1, name: 'Bộ câu hỏi' });
    // The page arrives outside the click, so its effects run a moment after it is in the document.
    await waitFor(() => expect(document.activeElement).toBe(heading));
  });

  it('shows a page for an unknown address, with a way back', async () => {
    renderApp({ path: '/nowhere' });
    expect(await screen.findByRole('heading', { name: 'Không tìm thấy trang' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Về menu chính' }).getAttribute('href')).toBe('/');
  });
});

describe('a page that fails to render', () => {
  function Fragile() {
    const [broken, setBroken] = useState(false);
    if (broken) throw new Error('boom: cannot read the fighter');
    return <button onClick={() => setBroken(true)}>Break</button>;
  }
  function Harness() {
    const { pathname } = useLocation();
    const navigate = useNavigate();
    return (
      <ErrorBoundary resetKey={pathname}>
        {pathname === '/' ? <p>Menu page</p> : <Fragile />}
        <button onClick={() => void navigate('/other')}>Elsewhere</button>
      </ErrorBoundary>
    );
  }

  it('is replaced by an explanation with the error, and the app recovers when the player goes to another page', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    render(
      <MemoryRouter initialEntries={['/fragile']}>
        <Harness />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Break' }));

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Trang này gặp lỗi');
    expect(alert.textContent).toContain('Dữ liệu đã lưu của bạn không bị ảnh hưởng.');
    expect(alert.textContent).toContain('boom: cannot read the fighter');
    expect(screen.getByRole('button', { name: 'Tải lại trang' })).toBeTruthy();
    expect(logged).toHaveBeenCalled();

    fireEvent.click(screen.getByRole('link', { name: 'Về menu chính' }));
    expect(await screen.findByText('Menu page')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
