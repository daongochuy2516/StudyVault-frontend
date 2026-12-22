import { render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RouteErrorPage } from './RouteErrorPage';

const h = vi.hoisted(() => ({ reload: vi.fn<(error: unknown) => boolean>() }));
vi.mock('../../lib/offline/chunkReload', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../lib/offline/chunkReload')>()),
  reloadForChunkError: h.reload,
}));

function renderThrowing(error: Error) {
  const Boom = () => {
    throw error;
  };
  const router = createMemoryRouter([
    { path: '/', element: <Boom />, errorElement: <RouteErrorPage /> },
  ]);
  render(<RouterProvider router={router} />);
}

describe('RouteErrorPage', () => {
  afterEach(() => {
    h.reload.mockReset();
    vi.restoreAllMocks();
  });

  it('lỗi tải chunk (tab bản cũ sau deploy): báo có bản mới, tự thử tải lại', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    renderThrowing(
      new TypeError('Failed to fetch dynamically imported module: https://x/assets/LoginPage-a.js'),
    );
    expect(screen.getByRole('heading', { name: 'StudyVault vừa có bản mới' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Tải lại' })).toBeInTheDocument();
    expect(h.reload).toHaveBeenCalledTimes(1);
  });

  it('lỗi khác: trang lỗi chung, không tự tải lại', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    renderThrowing(new Error('boom'));
    expect(screen.getByRole('heading', { name: 'Trang gặp lỗi' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Về trang chủ' })).toHaveAttribute('href', '/');
    expect(h.reload).not.toHaveBeenCalled();
  });
});
