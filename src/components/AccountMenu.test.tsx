import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import type { AuthState } from '../auth/AuthContext';
import { AccountMenu } from './AccountMenu';
import { ToastProvider } from './ui';

vi.mock('../api/auth', () => ({
  signOut: vi.fn<() => Promise<void>>().mockResolvedValue(undefined),
}));

const authState: { current: Partial<AuthState> } = vi.hoisted(() => ({ current: {} }));
vi.mock('../auth/AuthContext', () => ({ useAuth: () => authState.current }));

function renderMenu(isAdmin: boolean) {
  authState.current = {
    isAccount: true,
    isAdmin,
    user: null,
    profile: {
      id: 'u1',
      display_name: 'lan Anh',
      email: 'lan@vidu.vn',
      role: isAdmin ? 'admin' : 'member',
      disabled: false,
      created_at: '',
      updated_at: '',
      last_seen_at: null,
    },
  };
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <ToastProvider>
        <MemoryRouter>
          <AccountMenu />
          <button type="button">Bên ngoài</button>
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  );
}

describe('AccountMenu', () => {
  it('avatar là chữ cái đầu; Enter mở và focus mục đầu, mũi tên di chuyển, Esc đóng và trả focus', async () => {
    const user = userEvent.setup();
    renderMenu(true);
    const button = screen.getByRole('button', { name: 'Mở menu tài khoản' });
    expect(button).toHaveTextContent('L');
    expect(button).toHaveAttribute('aria-expanded', 'false');

    button.focus();
    await user.keyboard('{Enter}');
    expect(button).toHaveAttribute('aria-expanded', 'true');
    const items = screen.getAllByRole('menuitem');
    expect(items.map((i) => i.textContent)).toEqual([
      'Tài khoản',
      'Tiến độ của tôi',
      'Quản trị',
      'Hướng dẫn',
      'English',
      'Đăng xuất',
    ]);
    expect(items[0]).toHaveFocus();

    await user.keyboard('{ArrowDown}');
    expect(items[1]).toHaveFocus();
    await user.keyboard('{ArrowUp}{ArrowUp}');
    expect(items[5]).toHaveFocus();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(button).toHaveFocus();
  });

  it('người không phải admin không thấy mục Quản trị; bấm ra ngoài thì đóng', async () => {
    const user = userEvent.setup();
    renderMenu(false);
    await user.click(screen.getByRole('button', { name: 'Mở menu tài khoản' }));
    expect(screen.queryByRole('menuitem', { name: 'Quản trị' })).not.toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Tài khoản' })).toHaveAttribute('href', '/account');

    await user.click(screen.getByRole('button', { name: 'Bên ngoài' }));
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });
});
