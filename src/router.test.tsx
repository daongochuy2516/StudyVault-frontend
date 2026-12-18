import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { describe, expect, it } from 'vitest';
import { routes } from './router';
import { ThemeProvider } from './theme/ThemeProvider';

function renderAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  render(
    <ThemeProvider>
      <RouterProvider router={router} />
    </ThemeProvider>,
  );
}

describe('router', () => {
  it('trang chủ có tiêu đề', () => {
    renderAt('/');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Chào mừng tới StudyVault');
  });

  it('đường dẫn lạ hiện 404', () => {
    renderAt('/khong-co-trang-nay');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Không tìm thấy trang');
  });

  it('nút theme đổi data-theme', async () => {
    renderAt('/');
    const before = document.documentElement.getAttribute('data-theme');
    await userEvent.click(screen.getByRole('button', { name: 'Đổi giao diện sáng / tối' }));
    const after = document.documentElement.getAttribute('data-theme');
    expect(after).not.toBe(before);
    expect(['light', 'dark']).toContain(after);
  });
});
