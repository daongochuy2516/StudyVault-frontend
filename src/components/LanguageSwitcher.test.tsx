import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { useEffect, useState } from 'react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AuthState } from '../auth/AuthContext';
import { LanguageProvider } from '../i18n/LanguageProvider';
import { setLocale } from '../i18n/locale';
import { t } from '../i18n/t';
import { AccountMenu } from './AccountMenu';
import { ThemeProvider } from '../theme/ThemeProvider';
import { ThemeMenu } from './ThemeMenu';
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
      <ThemeProvider>
        <LanguageProvider>
          <ToastProvider>
            <MemoryRouter>{children}</MemoryRouter>
          </ToastProvider>
        </LanguageProvider>
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

/** Nút giao diện trên header (nhãn "Giao diện: …" / "Theme: …"). */
const themeButton = () => screen.getByRole('button', { name: /^(Giao diện|Theme):/ });

/** Khách chọn ngôn ngữ: mở menu giao diện rồi bấm mục ngôn ngữ. */
async function pickLanguage(user: UserEvent, name: string) {
  await user.click(themeButton());
  await user.click(screen.getByRole('menuitemradio', { name }));
}

describe('ThemeMenu: khách chọn ngôn ngữ trong menu giao diện (W15, thay chân trang)', () => {
  it('đổi sang English: chuỗi đổi, lưu lựa chọn, <html lang> = en, focus về nút; đổi lại được', async () => {
    const user = userEvent.setup();
    renderTree(
      <>
        <Plain />
        <ThemeMenu showLanguage />
      </>,
    );
    expect(screen.getByRole('heading')).toHaveTextContent('Trang chủ');
    await user.click(themeButton());
    const group = screen.getByRole('group', { name: 'Ngôn ngữ' });
    const viItem = within(group).getByRole('menuitemradio', { name: 'Tiếng Việt' });
    expect(viItem).toHaveAttribute('aria-checked', 'true');
    expect(viItem).toHaveClass('h-11');
    // Nhóm giao diện vẫn còn trong cùng menu.
    expect(
      within(screen.getByRole('group', { name: 'Giao diện' })).getAllByRole('menuitemradio'),
    ).toHaveLength(3);

    await user.click(within(group).getByRole('menuitemradio', { name: 'English' }));
    await waitFor(() => expect(screen.getByRole('heading')).toHaveTextContent('Home'));
    expect(localStorage.getItem('sv.lang')).toBe('en');
    expect(document.documentElement.lang).toBe('en');
    // Cây con dựng lại nhưng focus quay về nút giao diện (data-focus-key).
    expect(themeButton()).toHaveFocus();
    await user.click(themeButton());
    const en = within(screen.getByRole('group', { name: 'Language' })).getByRole('menuitemradio', {
      name: 'English',
    });
    expect(en).toHaveAttribute('aria-checked', 'true');
    expect(en).toHaveAttribute('lang', 'en');

    await user.click(screen.getByRole('menuitemradio', { name: 'Tiếng Việt' }));
    await waitFor(() => expect(screen.getByRole('heading')).toHaveTextContent('Trang chủ'));
    expect(localStorage.getItem('sv.lang')).toBe('vi');
  });

  it('đổi ngôn ngữ dựng lại cây con (state cục bộ về mặc định)', async () => {
    const user = userEvent.setup();
    renderTree(
      <>
        <Counter />
        <ThemeMenu showLanguage />
      </>,
    );
    await user.click(screen.getByRole('button', { name: 'n=0' }));
    expect(screen.getByRole('button', { name: 'n=1' })).toBeInTheDocument();
    await pickLanguage(user, 'English');
    await waitFor(() => expect(screen.getByRole('button', { name: 'n=0' })).toBeInTheDocument());
  });

  it('tài khoản (không showLanguage): menu chỉ có giao diện, không có ngôn ngữ', async () => {
    const user = userEvent.setup();
    renderTree(<ThemeMenu />);
    await user.click(themeButton());
    expect(screen.getAllByRole('menuitemradio')).toHaveLength(3);
    expect(screen.queryByRole('menuitemradio', { name: 'English' })).toBeNull();
    expect(screen.queryByRole('group')).toBeNull();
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
        <ThemeMenu showLanguage />
      </>,
    );
    await user.type(screen.getByRole('textbox', { name: 'nháp' }), 'abc');
    await pickLanguage(user, 'English');
    const dialog = await screen.findByRole('dialog', { name: 'Đổi ngôn ngữ khi chưa lưu?' });
    await user.click(within(dialog).getByRole('button', { name: 'Ở lại' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(screen.getByRole('textbox', { name: 'nháp' })).toHaveValue('abc');
    expect(localStorage.getItem('sv.lang')).toBe('vi');
    expect(document.documentElement.lang).toBe('vi');

    await pickLanguage(user, 'English');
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
        <ThemeMenu showLanguage />
      </>,
    );
    await pickLanguage(user, 'English');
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
