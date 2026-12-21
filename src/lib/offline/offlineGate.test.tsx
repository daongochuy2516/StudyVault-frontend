import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { Session } from '@supabase/supabase-js';
import { render, screen, waitFor, within } from '@testing-library/react';
import { useEffect } from 'react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Item } from '../../api/items';
import { setOfflineCacheForTesting } from '../../api/offline';
import type { SpaceAccess } from '../../api/spaces';
import { ToastProvider } from '../../components/ui';
import { ItemPage } from '../../features/space/ItemPage';
import { SpaceGate } from '../../features/space/SpaceGate';
import { createQuizCache, type QuizCache } from './quizCache';
import { memoryStore } from './store';

// Lối lui offline của SpaceGate + ItemPage (P6-20): space_access / danh sách mục không tới được
// server → dùng bản đã lưu của cùng danh tính, mở trang quiz với ngữ cảnh offline.

type Q<T> = {
  isPending: boolean;
  isError: boolean;
  isFetching: boolean;
  fetchStatus: 'fetching' | 'paused' | 'idle';
  error: unknown;
  data?: T;
  refetch: () => void;
};

const h = vi.hoisted(() => ({
  access: null as unknown as Q<SpaceAccess>,
  items: null as unknown as Q<Item[]>,
  uid: null as string | null,
  quizProps: [] as Record<string, unknown>[],
  quizMounts: 0,
}));
vi.mock('../../api/spaces', () => ({ useSpaceAccess: () => h.access }));
vi.mock('../../api/items', async (orig) => ({
  ...(await orig<typeof import('../../api/items')>()),
  useSpaceItems: () => h.items,
}));
vi.mock('../../api/auth', () => ({
  getSession: async () => (h.uid ? ({ user: { id: h.uid } } as Session) : null),
  onAuthChange: () => () => {},
}));
vi.mock('../../api/access', () => ({ useUnlockSpace: () => ({ isPending: false }) }));
vi.mock('../../auth/AuthContext', () => ({
  useAuth: () => ({ session: null, isAccount: false, isAdmin: false, isDisabled: false }),
  useAccountIdentity: () => null,
}));
vi.mock('../../components/Turnstile', () => ({ isCaptchaEnabled: false, Turnstile: () => null }));
vi.mock('../../features/quiz/QuizPage', () => ({
  default: function FakeQuizPage(p: Record<string, unknown>) {
    h.quizProps.push(p);
    // Đếm số lần dựng (mount): có mạng lại không được dựng lại trình làm quiz.
    useEffect(() => {
      h.quizMounts++;
    }, []);
    return <p>Quiz {String(p.title)}</p>;
  },
}));

const ANON = '22222222-2222-4222-8222-222222222222';
const ACCESS: SpaceAccess = {
  space: {
    id: 'sp1',
    slug: 'kinh-te',
    title: 'Kinh tế vĩ mô',
    description_md: null,
    cover_path: null,
    accent: null,
    icon: null,
    visibility: 'password',
    members_skip_password: false,
    listed: true,
    status: 'published',
    published_at: null,
  },
  can_view: true,
  reason: 'ok',
};

const PAUSED: Q<never> = {
  isPending: true,
  isError: false,
  isFetching: false,
  fetchStatus: 'paused',
  error: null,
  refetch: () => {},
};
const NETWORK_ERROR: Q<never> = {
  isPending: false,
  isError: true,
  isFetching: false,
  fetchStatus: 'idle',
  error: new TypeError('Failed to fetch'),
  refetch: () => {},
};

const FETCHING: Q<never> = { ...PAUSED, isFetching: true, fetchStatus: 'fetching' };
const ONLINE_ACCESS: Q<SpaceAccess> = {
  isPending: false,
  isError: false,
  isFetching: false,
  fetchStatus: 'idle',
  error: null,
  data: ACCESS,
  refetch: () => {},
};
const ITEM_ROW = {
  id: 'item-1',
  slug: 'trac-nghiem',
  title: 'Trắc nghiệm chương 1',
  type: 'quiz',
  status: 'published',
  summary: null,
  space_id: 'sp1',
  group_label: null,
  sort_order: 0,
  links: null,
  quizzes: { question_count: 1 },
};

let cache: QuizCache;

async function seed(identity: string) {
  await cache.save({
    identity,
    itemId: 'item-1',
    itemSlug: 'trac-nghiem',
    spaceSlug: 'kinh-te',
    title: 'Trắc nghiệm chương 1',
    summary: null,
    isDraft: false,
    mode: 'practice',
    quiz: {},
    quizUpdatedAt: '2026-12-01T00:00:00Z',
    spaceAccess: ACCESS,
  });
}

function renderAt(path: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const tree = () => (
    <QueryClientProvider client={client}>
      <ToastProvider>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/s/:spaceSlug" element={<SpaceGate />} />
            <Route
              path="/s/:spaceSlug/:itemSlug"
              element={<SpaceGate>{(access) => <ItemPage access={access} />}</SpaceGate>}
            />
          </Routes>
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>
  );
  const view = render(tree());
  return { rerender: () => view.rerender(tree()) };
}

beforeEach(() => {
  cache = createQuizCache(memoryStore());
  setOfflineCacheForTesting(cache);
  h.uid = ANON;
  h.quizProps = [];
  h.quizMounts = 0;
  h.access = PAUSED;
  h.items = PAUSED;
});
afterEach(() => setOfflineCacheForTesting(null));

describe('SpaceGate + ItemPage khi mất mạng', () => {
  it('trình duyệt báo offline: mở quiz đã lưu theo slug, kèm ngữ cảnh offline', async () => {
    await seed(ANON);
    renderAt('/s/kinh-te/trac-nghiem');
    expect(await screen.findByText('Quiz Trắc nghiệm chương 1')).toBeInTheDocument();
    expect(h.quizProps.at(-1)).toMatchObject({
      itemId: 'item-1',
      backHref: '/s/kinh-te',
      offline: { spaceSlug: 'kinh-te', itemSlug: 'trac-nghiem', access: ACCESS },
    });
  });

  it('lỗi mạng (có Wi-Fi nhưng không tới được server) cũng lui về bản lưu', async () => {
    await seed(ANON);
    h.access = NETWORK_ERROR;
    h.items = NETWORK_ERROR;
    renderAt('/s/kinh-te/trac-nghiem');
    expect(await screen.findByText('Quiz Trắc nghiệm chương 1')).toBeInTheDocument();
  });

  it('danh tính khác (phiên đã bị xoá → khách) không thấy bản lưu: báo mất mạng', async () => {
    await seed(ANON);
    h.uid = null;
    renderAt('/s/kinh-te/trac-nghiem');
    expect(await screen.findByText(/Không kết nối được máy chủ/)).toBeInTheDocument();
    expect(h.quizProps).toHaveLength(0);
  });

  it('slug mục chưa từng lưu: báo mất mạng', async () => {
    await seed(ANON);
    renderAt('/s/kinh-te/bai-khac');
    expect(await screen.findByText(/Không kết nối được máy chủ/)).toBeInTheDocument();
    expect(h.quizProps).toHaveLength(0);
  });

  it('online nói cần mật khẩu: xoá bản lưu của không gian, hiện trang khoá', async () => {
    await seed(ANON);
    h.access = {
      isPending: false,
      isError: false,
      isFetching: false,
      fetchStatus: 'idle',
      error: null,
      data: { ...ACCESS, can_view: false, reason: 'need_password' },
      refetch: () => {},
    };
    renderAt('/s/kinh-te/trac-nghiem');
    expect(await screen.findByText('Không gian này cần mật khẩu')).toBeInTheDocument();
    await vi.waitFor(async () => {
      expect(await cache.readAccess(ANON, 'kinh-te')).toBeNull();
    });
    expect(await cache.readQuiz(ANON, 'item-1')).toBeNull();
  });

  it('trang không gian khi mất mạng: liệt kê quiz đã lưu (không skeleton mãi)', async () => {
    await seed(ANON);
    renderAt('/s/kinh-te');
    expect(await screen.findByRole('heading', { level: 1, name: 'Kinh tế vĩ mô' })).toBeVisible();
    expect(screen.getByText(/chỉ mở được các quiz bạn đã mở trên máy này/)).toBeInTheDocument();
    const link = screen.getByRole('link', { name: /Trắc nghiệm chương 1/ });
    expect(link).toHaveAttribute('href', '/s/kinh-te/trac-nghiem');
  });

  it('space_access còn trong bộ nhớ nhưng danh sách mục không tải được: vẫn liệt kê quiz đã lưu', async () => {
    await seed(ANON);
    h.access = { ...ONLINE_ACCESS };
    renderAt('/s/kinh-te');
    const list = await screen.findByRole('region', { name: 'Kinh tế vĩ mô' });
    expect(within(list).getByRole('link', { name: /Trắc nghiệm chương 1/ })).toBeInTheDocument();
  });

  it('trang không gian khi mất mạng, danh tính khác: báo mất mạng', async () => {
    await seed(ANON);
    h.uid = null;
    renderAt('/s/kinh-te');
    expect(await screen.findByText(/Không kết nối được máy chủ/)).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Trắc nghiệm/ })).not.toBeInTheDocument();
  });

  it('có mạng lại: query chạy lại rồi có dữ liệu, trình làm quiz không bị dựng lại', async () => {
    await seed(ANON);
    const { rerender } = renderAt('/s/kinh-te/trac-nghiem');
    expect(await screen.findByText('Quiz Trắc nghiệm chương 1')).toBeInTheDocument();
    // useEffect của trình làm quiz có thể chạy sau lần vẽ đầu khi máy CI chậm.
    await waitFor(() => expect(h.quizMounts).toBe(1));

    // Có mạng: TanStack chạy tiếp query đang dừng (pending + fetching, chưa có dữ liệu).
    h.access = FETCHING;
    h.items = FETCHING;
    rerender();
    expect(screen.getByText('Quiz Trắc nghiệm chương 1')).toBeInTheDocument();

    // space_access về trước, danh sách mục về sau.
    h.access = { ...ONLINE_ACCESS };
    rerender();
    expect(screen.getByText('Quiz Trắc nghiệm chương 1')).toBeInTheDocument();
    h.items = {
      ...ONLINE_ACCESS,
      data: [ITEM_ROW],
    } as unknown as Q<Item[]>;
    rerender();
    expect(screen.getByText('Quiz Trắc nghiệm chương 1')).toBeInTheDocument();
    expect(h.quizMounts).toBe(1);
    expect(h.quizProps.at(-1)).toMatchObject({ itemId: 'item-1' });
  });
});
