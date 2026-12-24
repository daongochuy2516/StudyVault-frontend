// Vài trang thật hiển thị bằng tiếng Anh (W15, D-49): tiêu đề / nhãn đúng bản dịch và không còn
// chữ tiếng Việt lọt ra ngoài các chỗ cố ý giữ nguyên (từ khoá gõ cho Claude, tên mẫu prompt, ví dụ
// tìm không dấu, ví dụ cú pháp :::quiz). Danh sách chữ tiếng Việt còn lại được chụp snapshot để
// thay đổi phải có chủ ý.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { AuthState } from '../auth/AuthContext';
import { ToastProvider } from '../components/ui';
import { LoginPage } from '../features/auth/LoginPage';
import HelpPage from '../features/help/HelpPage';
import { getLocale, setLocale } from './locale';

vi.mock('../api/auth', () => ({
  signIn: vi.fn<typeof import('../api/auth').signIn>(),
  resendConfirmation: vi.fn<typeof import('../api/auth').resendConfirmation>(),
  signOut: vi.fn<typeof import('../api/auth').signOut>(),
  fetchProfile: vi.fn<typeof import('../api/auth').fetchProfile>(),
  getSession: vi.fn<typeof import('../api/auth').getSession>(),
}));
vi.mock('../components/Turnstile', () => ({ Turnstile: () => null, isCaptchaEnabled: false }));
vi.mock('../api/prompts', () => ({
  usePromptOverrides: () => ({ data: [], isPending: false, fetchStatus: 'idle' }),
}));
vi.mock('../theme/ThemeContext', () => ({ useTheme: () => ({ theme: 'light' }) }));

const auth: { current: Partial<AuthState> } = vi.hoisted(() => ({
  current: {
    status: 'ready',
    session: null,
    user: null,
    profile: null,
    isAnonymous: false,
    isAccount: false,
    isAdmin: false,
    isEditor: false,
  },
}));
vi.mock('../auth/AuthContext', () => ({
  useAuth: () => auth.current,
  useAccountIdentity: () => null,
}));

beforeAll(async () => {
  await setLocale('en');
});
afterAll(async () => {
  await setLocale('vi');
});

function renderAt(url: string, element: ReactNode, path: string) {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <ToastProvider>
        <MemoryRouter initialEntries={[url]}>
          <Routes>
            <Route path={path} element={element} />
          </Routes>
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  );
}

// Chữ cái chỉ tiếng Việt mới có (không tính chữ Latin cơ bản).
const VI_WORD =
  /[\p{L}]*[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ][\p{L}]*/giu;

function vietnameseWords(root: HTMLElement): string[] {
  const text = root.textContent ?? '';
  return [...new Set([...text.matchAll(VI_WORD)].map((m) => m[0]))].sort();
}

describe('trang bằng tiếng Anh', () => {
  it('đã bật tiếng Anh', () => {
    expect(getLocale()).toBe('en');
    expect(document.documentElement.lang).toBe('en');
  });

  it('/login: nhãn, nút và không còn chữ tiếng Việt', () => {
    const { container } = renderAt('/login', <LoginPage />, '/login');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Sign in');
    expect(screen.getByLabelText(/^Email/)).toBeInTheDocument();
    expect(screen.getByLabelText(/^Password/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeInTheDocument();
    expect(vietnameseWords(container)).toEqual([]);
  });

  it('/help (khách): mục lục tiếng Anh, chữ tiếng Việt chỉ ở chỗ cố ý giữ', () => {
    auth.current = { ...auth.current, isAdmin: false, isEditor: false };
    const { container } = renderAt('/help', <HelpPage />, '/help');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Help');
    const toc = screen.getByRole('navigation', { name: /contents/i });
    expect(
      within(toc)
        .getAllByRole('link')
        .map((a) => a.textContent),
    ).toMatchSnapshot('help toc');
    expect(vietnameseWords(container)).toMatchSnapshot('vietnamese words left');
  });

  it('/help (admin): thêm các mục cho biên tập viên, vẫn tiếng Anh', () => {
    auth.current = { ...auth.current, isAdmin: true, isEditor: false };
    renderAt('/help', <HelpPage />, '/help');
    expect(
      screen.getByRole('heading', { level: 2, name: 'Trash and restore' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Import with AI' })).toBeInTheDocument();
  });
});
