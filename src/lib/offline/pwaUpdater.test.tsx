import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { Session } from '@supabase/supabase-js';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { useEffect } from 'react';
import type { RegisterSWOptions } from 'virtual:pwa-register';
import { MemoryRouter, useNavigate, type NavigateFunction } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setOfflineCacheForTesting } from '../../api/offline';
import {
  isActiveQuiz,
  PwaUpdater,
  resetPwaRegistrationForTesting,
  type RegisterSW,
} from '../../components/PwaUpdater';
import { createQuizCache } from './quizCache';
import { memoryStore } from './store';

const h = vi.hoisted(() => ({ uid: null as string | null }));
vi.mock('../../api/auth', () => ({
  getSession: async () => (h.uid ? ({ user: { id: h.uid } } as Session) : null),
  onAuthChange: () => () => {},
}));
// Mất mạng: danh tính lấy từ phiên lưu trên máy (localStorage), không chờ getSession.
vi.mock('../supabase', () => ({ supabase: { auth: { storageKey: 'sb-test-auth-token' } } }));
function signInStored(uid: string | null) {
  if (uid) localStorage.setItem('sb-test-auth-token', JSON.stringify({ user: { id: uid } }));
  else localStorage.removeItem('sb-test-auth-token');
}

const ANON = '22222222-2222-4222-8222-222222222222';

const nav: { current: NavigateFunction } = { current: () => {} };
function NavigateProbe() {
  const navigateTo = useNavigate();
  useEffect(() => {
    nav.current = navigateTo;
  }, [navigateTo]);
  return null;
}
const navigate = (to: string) => void nav.current(to);

interface Harness {
  options: () => RegisterSWOptions;
  update: ReturnType<typeof vi.fn<(reload?: boolean) => Promise<void>>>;
  reload: ReturnType<typeof vi.fn<() => void>>;
}

async function renderUpdater(path: string, enabled = true): Promise<Harness> {
  let captured: RegisterSWOptions | null = null;
  const update = vi.fn<(reload?: boolean) => Promise<void>>(async () => {});
  const reload = vi.fn<() => void>();
  const registerSW: RegisterSW = (options) => {
    captured = options;
    return update;
  };
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <NavigateProbe />
        <PwaUpdater enabled={enabled} loadRegister={async () => registerSW} reload={reload} />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  // Không bật thì không có gì để đợi (registerSW không được gọi).
  await vi.waitFor(() => expect(enabled ? captured : 'skip').not.toBeNull());
  return { options: () => captured!, update, reload };
}

function setBrowserOnline(online: boolean) {
  Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => online });
  window.dispatchEvent(new Event(online ? 'online' : 'offline'));
}

beforeEach(() => {
  resetPwaRegistrationForTesting();
  h.uid = null;
  localStorage.clear();
});
afterEach(() => {
  delete (navigator as { onLine?: boolean }).onLine;
  setOfflineCacheForTesting(null);
});

describe('PwaUpdater', () => {
  it('đang ở màn làm bài (?view=play) thì không hỏi tải lại', () => {
    expect(isActiveQuiz('?view=play')).toBe(true);
    expect(isActiveQuiz('?view=play&q=3')).toBe(true);
    expect(isActiveQuiz('?view=result')).toBe(false);
    expect(isActiveQuiz('')).toBe(false);
  });

  it('không bật (dev / test): không đăng ký service worker, không vẽ gì', async () => {
    const load = vi.fn<() => Promise<RegisterSW>>();
    const client = new QueryClient();
    const { container } = render(
      <QueryClientProvider client={client}>
        <MemoryRouter>
          <PwaUpdater enabled={false} loadRegister={load} />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect(container).toBeEmptyDOMElement();
    expect(load).not.toHaveBeenCalled();
  });

  it('có bản mới: hiện thẻ; bấm "Tải lại" gửi SKIP_WAITING (updateSW)', async () => {
    const sw = await renderUpdater('/');
    expect(sw.options().onNeedReload).toEqual(expect.any(Function));
    expect(screen.queryByText('Có bản mới')).not.toBeInTheDocument();
    act(() => sw.options().onNeedRefresh?.());
    expect(screen.getByText('Có bản mới')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Tải lại' }));
    expect(sw.update).toHaveBeenCalledWith(true);
    expect(sw.reload).not.toHaveBeenCalled();
  });

  it('bản mới nắm quyền khi không làm bài (tab này / tab khác bấm Tải lại): tải lại ngay', async () => {
    const sw = await renderUpdater('/s/triet-hoc/trac-nghiem?view=result');
    act(() => sw.options().onNeedReload?.());
    expect(sw.reload).toHaveBeenCalledTimes(1);
  });

  it('review W11: tab khác cho bản mới nắm quyền giữa lúc làm bài thì không tải lại; làm xong mới hiện thẻ', async () => {
    const sw = await renderUpdater('/s/triet-hoc/trac-nghiem?view=play');
    act(() => {
      sw.options().onNeedRefresh?.();
      sw.options().onNeedReload?.();
    });
    expect(sw.reload).not.toHaveBeenCalled();
    expect(screen.queryByText('Có bản mới')).not.toBeInTheDocument();

    // Nộp bài → màn kết quả: thẻ hiện, người học tự bấm. Không còn worker chờ: tải lại thường.
    act(() => navigate('/s/triet-hoc/trac-nghiem?view=result'));
    expect(screen.getByText('Có bản mới')).toBeInTheDocument();
    expect(sw.reload).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Tải lại' }));
    expect(sw.reload).toHaveBeenCalledTimes(1);
    expect(sw.update).not.toHaveBeenCalled();
  });

  it('đã bấm "Để sau" thì ẩn; bản mới nắm quyền lúc làm bài thì hiện lại sau khi làm xong', async () => {
    const sw = await renderUpdater('/');
    act(() => sw.options().onNeedRefresh?.());
    fireEvent.click(screen.getByRole('button', { name: 'Để sau' }));
    expect(screen.queryByText('Có bản mới')).not.toBeInTheDocument();
    act(() => navigate('/s/triet-hoc/trac-nghiem?view=play'));
    act(() => sw.options().onNeedReload?.());
    expect(sw.reload).not.toHaveBeenCalled();
    act(() => navigate('/s/triet-hoc/trac-nghiem'));
    expect(screen.getByText('Có bản mới')).toBeInTheDocument();
  });
});

describe('PwaUpdater: nút "Quiz đã lưu" khi mất mạng (review W11)', () => {
  async function seed(identity: string) {
    const cache = createQuizCache(memoryStore());
    setOfflineCacheForTesting(cache);
    await cache.save({
      identity,
      itemId: 'item-1',
      itemSlug: 'trac-nghiem',
      spaceSlug: 'triet-hoc',
      title: 'Trắc nghiệm ôn tập',
      summary: null,
      isDraft: false,
      mode: 'practice',
      quiz: {},
      quizUpdatedAt: '2026-12-01T00:00:00Z',
      spaceAccess: {
        space: {
          id: 'sp1',
          slug: 'triet-hoc',
          title: 'Triết học',
          description_md: null,
          cover_path: null,
          accent: null,
          icon: null,
          visibility: 'public',
          members_skip_password: false,
          listed: true,
          status: 'published',
          published_at: null,
        },
        can_view: true,
        reason: 'ok',
      },
    });
  }

  it('mất mạng: nút mở danh sách quiz đã lưu của danh tính này, bấm link thì đóng hộp', async () => {
    signInStored(ANON);
    await seed(ANON);
    await renderUpdater('/', false);
    expect(screen.queryByRole('button', { name: /quiz đã lưu/ })).not.toBeInTheDocument();

    act(() => setBrowserOnline(false));
    const open = await screen.findByRole('button', { name: 'Đang offline · 1 quiz đã lưu' });
    fireEvent.click(open);
    const dialog = await screen.findByRole('dialog', { name: 'Quiz đã lưu trên máy này' });
    // Lớp nút nằm trên hộp thoại: ẩn (không gỡ) trong lúc hộp mở để khỏi che danh sách.
    expect(open).toHaveClass('invisible');
    const link = within(dialog).getByRole('link', { name: /Trắc nghiệm ôn tập/ });
    expect(link).toHaveAttribute('href', '/s/triet-hoc/trac-nghiem');
    expect(within(dialog).getByRole('heading', { name: 'Triết học' })).toBeInTheDocument();

    act(() => setBrowserOnline(true));
    expect(screen.queryByRole('button', { name: /quiz đã lưu/ })).not.toBeInTheDocument();
  });

  it('trang mục (quiz đang mở sẵn bản lưu): không hiện nút nổi; trang không gian thì có', async () => {
    signInStored(ANON);
    await seed(ANON);
    setBrowserOnline(false);
    await renderUpdater('/s/triet-hoc/trac-nghiem', false);
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });
    expect(screen.queryByRole('button', { name: /quiz đã lưu/ })).not.toBeInTheDocument();

    act(() => navigate('/s/triet-hoc'));
    expect(
      await screen.findByRole('button', { name: 'Đang offline · 1 quiz đã lưu' }),
    ).toBeVisible();
  });

  it('danh tính khác không có bản lưu: không hiện nút; đang làm bài cũng không hiện', async () => {
    await seed(ANON);
    signInStored(null);
    setBrowserOnline(false);
    await renderUpdater('/', false);
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });
    expect(screen.queryByRole('button', { name: /quiz đã lưu/ })).not.toBeInTheDocument();

    signInStored(ANON);
    act(() => navigate('/s/triet-hoc/trac-nghiem?view=play'));
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });
    expect(screen.queryByRole('button', { name: /quiz đã lưu/ })).not.toBeInTheDocument();
  });
});
