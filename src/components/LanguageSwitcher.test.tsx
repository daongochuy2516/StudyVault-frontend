import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useEffect, useState } from 'react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AuthState } from '../auth/AuthContext';
import { LanguageProvider } from '../i18n/LanguageProvider';
import { setLocale } from '../i18n/locale';
import { t } from '../i18n/t';
import { AccountMenu } from './AccountMenu';
import { LanguageSwitcher } from './LanguageSwitcher';
import { ToastProvider } from './ui';

vi.mock('../api/auth', () => ({
  signOut: vi.fn<() => Promise<void>>().mockResolvedValue(undefined),
}));

const authState: { current: Partial<AuthState> } = vi.hoisted(() => ({ current: {} }));
vi.mock('../auth/AuthContext', () => ({ useAuth: () => authState.current }));

afterEach(async () => {
  await setLocale('vi');
});

/** Thành phần đọc t() thường, không theo dõi ngôn ngữ: chỉ đổi nhờ LanguageProvider dựng lại. */
function Plain() {
  return <h1>{t('nav.home')}</h1>;
}

function Counter() {
  const [n, setN] = useState(0);
  return (
    <button type="button" onClick={() => setN(n + 1)}>
      n={n}
    </button>
  );
}

function renderTree(children: React.ReactNode) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <LanguageProvider>
        <ToastProvider>
          <MemoryRouter>{children}</MemoryRouter>
        </ToastProvider>
      </LanguageProvider>
    </QueryClientProvider>,
  );
}

describe('LanguageSwitcher (chân trang)', () => {
  it('khách đổi sang English: chuỗi đổi, lưu lựa chọn, <html lang> = en; đổi lại được', async () => {
    const user = userEvent.setup();
    renderTree(
      <>
        <Plain />
        <LanguageSwitcher />
      </>,
    );
    expect(screen.getByRole('heading')).toHaveTextContent('Trang chủ');
    const group = screen.getByRole('group', { name: 'Ngôn ngữ' });
    const viButton = screen.getByRole('button', { name: 'Tiếng Việt' });
    expect(group).toContainElement(viButton);
    expect(viButton).toHaveAttribute('aria-pressed', 'true');
    expect(viButton).toHaveClass('h-11');

    await user.click(screen.getByRole('button', { name: 'English' }));
    await waitFor(() => expect(screen.getByRole('heading')).toHaveTextContent('Home'));
    expect(localStorage.getItem('sv.lang')).toBe('en');
    expect(document.documentElement.lang).toBe('en');
    expect(screen.getByRole('group', { name: 'Language' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'English' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'English' })).toHaveAttribute('lang', 'en');
    // Cây con dựng lại nhưng focus quay về đúng nút vừa bấm.
    expect(screen.getByRole('button', { name: 'English' })).toHaveFocus();

    await user.click(screen.getByRole('button', { name: 'Tiếng Việt' }));
    await waitFor(() => expect(screen.getByRole('heading')).toHaveTextContent('Trang chủ'));
    expect(localStorage.getItem('sv.lang')).toBe('vi');
  });

  it('đổi ngôn ngữ dựng lại cây con (state cục bộ về mặc định)', async () => {
    const user = userEvent.setup();
    renderTree(
      <>
        <Counter />
        <LanguageSwitcher />
      </>,
    );
    await user.click(screen.getByRole('button', { name: 'n=0' }));
    expect(screen.getByRole('button', { name: 'n=1' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'English' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'n=0' })).toBeInTheDocument());
  });
});

/** Giả một trang soạn thảo còn thay đổi chưa lưu (chốt beforeunload như LessonEditor). */
function DirtyEditor() {
  const [text, setText] = useState('');
  useEffect(() => {
    if (!text) return;
    const guard = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', guard);
    return () => window.removeEventListener('beforeunload', guard);
  }, [text]);
  return <input aria-label="nháp" value={text} onChange={(e) => setText(e.target.value)} />;
}

describe('đổi ngôn ngữ khi trang còn thay đổi chưa lưu', () => {
  it('hỏi trước; "Ở lại" giữ nguyên chữ đang gõ, "Vẫn đổi" mới đổi', async () => {
    const user = userEvent.setup();
    renderTree(
      <>
        <DirtyEditor />
        <LanguageSwitcher />
      </>,
    );
    await user.type(screen.getByRole('textbox', { name: 'nháp' }), 'abc');
    await user.click(screen.getByRole('button', { name: 'English' }));
    const dialog = await screen.findByRole('dialog', { name: 'Đổi ngôn ngữ khi chưa lưu?' });
    await user.click(within(dialog).getByRole('button', { name: 'Ở lại' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByRole('textbox', { name: 'nháp' })).toHaveValue('abc');
    expect(localStorage.getItem('sv.lang')).toBe('vi');
    expect(document.documentElement.lang).toBe('vi');

    await user.click(screen.getByRole('button', { name: 'English' }));
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Vẫn đổi' }),
    );
    await waitFor(() => expect(document.documentElement.lang).toBe('en'));
    expect(localStorage.getItem('sv.lang')).toBe('en');
    expect(screen.getByRole('textbox', { name: 'nháp' })).toHaveValue('');
  });

  it('không có thay đổi chưa lưu: đổi ngay, không hỏi', async () => {
    const user = userEvent.setup();
    renderTree(
      <>
        <DirtyEditor />
        <LanguageSwitcher />
      </>,
    );
    await user.click(screen.getByRole('button', { name: 'English' }));
    await waitFor(() => expect(document.documentElement.lang).toBe('en'));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('AccountMenu: mục đổi ngôn ngữ', () => {
  it('mục "English" đổi giao diện sang tiếng Anh, rồi thành "Tiếng Việt"', async () => {
    const user = userEvent.setup();
    authState.current = {
      isAccount: true,
      isAdmin: false,
      isEditor: false,
      user: null,
      profile: {
        id: 'u1',
        display_name: 'Lan',
        email: 'lan@vidu.vn',
        role: 'member',
        disabled: false,
        created_at: '',
        updated_at: '',
        last_seen_at: null,
      },
    } as Partial<AuthState>;
    renderTree(<AccountMenu />);

    await user.click(screen.getByRole('button', { name: 'Mở menu tài khoản' }));
    const item = screen.getByRole('menuitem', { name: 'Đổi ngôn ngữ sang English' });
    expect(item).toHaveTextContent('English');
    await user.click(item);

    await waitFor(() => expect(document.documentElement.lang).toBe('en'));
    // Nhãn nút đọc lại qua t() sau khi đổi: đúng cả khi part auth chưa dịch (fallback vi) lẫn đã dịch.
    await user.click(await screen.findByRole('button', { name: t('menu.open') }));
    expect(
      screen.getByRole('menuitem', { name: 'Switch language to Tiếng Việt' }),
    ).toHaveTextContent('Tiếng Việt');
  });
});
