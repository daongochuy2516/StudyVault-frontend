import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider } from './auth/AuthProvider';
import { ToastProvider } from './components/ui';
import { routes } from './router';
import { ThemeProvider } from './theme/ThemeProvider';

const h = vi.hoisted(() => ({
  settings: null as { site_name: string; tagline: string | null } | null,
}));

// Khách chưa đăng nhập, chưa có không gian nào: không chạm mạng.
vi.mock('./api/auth', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./api/auth')>()),
  getSession: async () => null,
  onAuthChange: () => () => {},
  fetchProfile: async () => null,
  touchLastSeen: async () => {},
}));
vi.mock('./api/spaces', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./api/spaces')>()),
  listHomeSpaces: async () => [],
}));

vi.mock('./api/settings', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./api/settings')>()),
  useSiteSettings: () => ({ data: h.settings }),
}));

function renderAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] });
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <ToastProvider>
            <RouterProvider router={router} />
          </ToastProvider>
        </AuthProvider>
      </QueryClientProvider>
    </ThemeProvider>,
  );
}

beforeEach(() => {
  h.settings = null;
});

describe('router', () => {
  it('trang chủ có tiêu đề', async () => {
    renderAt('/');
    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('Tài liệu ôn thi');
  });

  it('đường dẫn lạ hiện 404', async () => {
    renderAt('/khong-co-trang-nay');
    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent(
      'Không tìm thấy trang',
    );
  });

  it('khách vào /admin bị chuyển tới đăng nhập, không thấy trang quản trị', async () => {
    renderAt('/admin');
    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent('Đăng nhập');
    expect(screen.queryByText('Quản trị')).not.toBeInTheDocument();
  });

  it('khách vào /account bị chuyển tới đăng nhập', async () => {
    renderAt('/account');
    expect(await screen.findByRole('button', { name: /đăng nhập/i })).toBeInTheDocument();
  });

  it('menu giao diện: khách chọn Sáng / Tối / Theo hệ thống', async () => {
    const user = userEvent.setup();
    localStorage.removeItem('sv.theme');
    renderAt('/');
    const button = await screen.findByRole('button', { name: 'Giao diện: Theo hệ thống' });
    expect(button).toHaveAttribute('aria-haspopup', 'menu');

    await user.click(button);
    expect(screen.getByRole('menu', { name: 'Chọn giao diện' })).toBeInTheDocument();
    expect(screen.getByRole('menuitemradio', { name: 'Theo hệ thống' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    // Mở menu thì focus vào mục đang chọn
    expect(screen.getByRole('menuitemradio', { name: 'Theo hệ thống' })).toHaveFocus();
    await user.click(screen.getByRole('menuitemradio', { name: 'Tối' }));
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(localStorage.getItem('sv.theme')).toBe('dark');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Giao diện: Tối' })).toHaveFocus();

    // Bàn phím: ↓ mở, ↑ ↓ di chuyển, Enter chọn
    await user.keyboard('{ArrowDown}');
    expect(screen.getByRole('menuitemradio', { name: 'Tối' })).toHaveFocus();
    await user.keyboard('{ArrowUp}{Enter}');
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');

    // Quay về theo hệ thống: bỏ lựa chọn đã lưu (jsdom: hệ thống không tối)
    await user.click(screen.getByRole('button', { name: 'Giao diện: Sáng' }));
    await user.click(screen.getByRole('menuitemradio', { name: 'Theo hệ thống' }));
    expect(localStorage.getItem('sv.theme')).toBeNull();
    expect(screen.getByRole('button', { name: 'Giao diện: Theo hệ thống' })).toBeInTheDocument();

    // Esc đóng menu, trả focus về nút
    await user.click(screen.getByRole('button', { name: 'Giao diện: Theo hệ thống' }));
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Giao diện: Theo hệ thống' })).toHaveFocus();
  });

  it('menu giao diện: khách mở được hộp thoại hình nền bằng bàn phím', async () => {
    const user = userEvent.setup();
    renderAt('/');
    await user.click(await screen.findByRole('button', { name: /^Giao diện:/ }));
    await user.keyboard('{End}');
    expect(screen.getByRole('menuitem', { name: 'Hình nền…' })).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(await screen.findByRole('dialog', { name: 'Hình nền' })).toBeInTheDocument();
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('tên trang và khẩu hiệu mặc định khi chưa có cài đặt', async () => {
    renderAt('/');
    expect(await screen.findByRole('link', { name: 'StudyVault' })).toHaveAttribute('href', '/');
    expect(screen.getByText('Quiz, bài học và tài liệu ôn thi ở một chỗ.')).toBeInTheDocument();
    expect(document.title).toBe('StudyVault');
  });

  it('tên trang và khẩu hiệu lấy từ /admin/settings', async () => {
    h.settings = { site_name: 'Ôn Thi K68', tagline: 'Học mỗi ngày một chút' };
    renderAt('/');
    expect(await screen.findByRole('link', { name: 'Ôn Thi K68' })).toHaveAttribute('href', '/');
    expect(screen.getByText('Học mỗi ngày một chút')).toBeInTheDocument();
    expect(document.title).toBe('Ôn Thi K68');
  });
});
