import { cleanup, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Item } from '../../api/items';
import type { AccessSpace, SpaceAccess } from '../../api/spaces';
import { ToastProvider } from '../../components/ui';
import { ItemPage } from './ItemPage';
import { readRecent } from './recent';
import { SpaceGate } from './SpaceGate';

type Q<T> = {
  isPending: boolean;
  isError: boolean;
  isFetching: boolean;
  data?: T;
  refetch: () => void;
};

const h = vi.hoisted(() => ({
  access: null as unknown as Q<SpaceAccess>,
  items: null as unknown as Q<Item[]>,
  auth: { session: null, isAccount: false, isAdmin: false, isDisabled: false },
  slugs: [] as string[],
}));

// Beacon lượt xem (P6-24) gọi useMutation: test này không có QueryClientProvider.
vi.mock('../../api/views', () => ({ useRecordView: () => undefined }));
vi.mock('../../api/spaces', () => ({
  useSpaceAccess: (slug: string) => {
    h.slugs.push(slug);
    return h.access;
  },
}));
vi.mock('../../api/items', async (orig) => ({
  ...(await orig<typeof import('../../api/items')>()),
  useSpaceItems: () => h.items,
}));
vi.mock('../../api/access', () => ({
  useUnlockSpace: () => ({ mutateAsync: vi.fn<() => Promise<void>>(), isPending: false }),
}));
vi.mock('../../auth/AuthContext', () => ({
  useAuth: () => h.auth,
  useAccountIdentity: () => null,
}));
vi.mock('../../components/Turnstile', () => ({ isCaptchaEnabled: false, Turnstile: () => null }));
// Trình đọc bài học / PDF / HTML là chunk lười có truy vấn riêng: thay bằng bản giả (test riêng ở
// ItemPage.test.tsx và src/features/lesson, src/features/files).
vi.mock('../lesson/LessonReader', () => ({
  default: ({ itemId }: { itemId: string }) => <p>Trình đọc bài học {itemId}</p>,
}));

const space: AccessSpace = {
  id: 'sp1',
  slug: 'triet',
  title: 'Triết học',
  description_md: null,
  cover_path: null,
  accent: null,
  icon: '📚',
  visibility: 'public',
  members_skip_password: false,
  listed: true,
  status: 'published',
  published_at: null,
};

function item(p: Partial<Item> & Pick<Item, 'slug' | 'title' | 'type'>): Item {
  return {
    id: p.slug,
    created_at: '',
    created_by: null,
    deleted_at: null,
    deleted_by: null,
    group_label: null,
    sort_order: 0,
    space_id: 'sp1',
    status: 'published',
    summary: null,
    updated_at: '',
    links: null,
    ...p,
  };
}

const ok = <T,>(data: T): Q<T> => ({
  isPending: false,
  isError: false,
  isFetching: false,
  data,
  refetch: vi.fn<() => void>(),
});

function Where() {
  const l = useLocation();
  return <span data-testid="where">{l.pathname + l.search + l.hash}</span>;
}

function renderAt(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <Where />
      <ToastProvider>
        <Routes>
          <Route path="/s/:spaceSlug" element={<SpaceGate />} />
          <Route
            path="/s/:spaceSlug/:itemSlug"
            element={<SpaceGate>{(a) => <ItemPage access={a} />}</SpaceGate>}
          />
        </Routes>
      </ToastProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  localStorage.clear();
  h.slugs = [];
  h.auth = { session: null, isAccount: false, isAdmin: false, isDisabled: false };
  h.access = ok<SpaceAccess>({ space, can_view: true, reason: 'ok' });
  h.items = ok<Item[]>([]);
});

describe('SpaceGate', () => {
  it('đang tải → khung chờ', () => {
    h.access = { ...ok<SpaceAccess>(undefined as never), isPending: true };
    renderAt('/s/triet');
    expect(screen.getByRole('status')).toHaveAttribute('aria-busy', 'true');
  });

  it('không tồn tại (gồm private) → 404', () => {
    h.access = ok<SpaceAccess>({ space: null, can_view: false, reason: 'not_found' });
    renderAt('/s/khong-co');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Không tìm thấy trang');
  });

  it('cần mật khẩu → trang khoá', () => {
    h.access = ok<SpaceAccess>({
      space: { ...space, visibility: 'password' },
      can_view: false,
      reason: 'need_password',
    });
    renderAt('/s/triet');
    expect(screen.getByRole('button', { name: 'Mở khoá' })).toBeInTheDocument();
  });

  it('xem được → danh sách mục theo nhóm; mục link mở tab mới', () => {
    h.items = ok([
      item({ slug: 'q1', title: 'Quiz chương 1', type: 'quiz', group_label: 'Chương 1' }),
      item({
        slug: 'wiki',
        title: 'Wikipedia',
        type: 'link',
        group_label: 'Tham khảo',
        links: { url: 'https://vi.wikipedia.org/wiki/Triết_học', note_md: null },
      }),
    ]);
    renderAt('/s/triet');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Triết học');
    expect(screen.getByRole('heading', { name: 'Chương 1' })).toBeInTheDocument();

    const quiz = screen.getByRole('link', { name: /Quiz chương 1/ });
    expect(quiz).toHaveAttribute('href', '/s/triet/q1');

    const ext = screen.getByRole('link', { name: /Liên kết:.*Wikipedia/ });
    expect(ext).toHaveAttribute('target', '_blank');
    expect(ext).toHaveAttribute('rel', 'noopener noreferrer');
    expect(screen.getByRole('link', { name: 'Xem ghi chú: Wikipedia' })).toHaveAttribute(
      'href',
      '/s/triet/wiki',
    );
    expect(screen.queryByText('Nháp')).not.toBeInTheDocument();
  });

  it('một nhóm không tên gọi là "Nội dung"; lẫn với nhóm có tên thì gọi là "Khác"', () => {
    const loose = item({ slug: 'a', title: 'Bài lẻ', type: 'lesson' });
    h.items = ok([loose]);
    renderAt('/s/triet');
    expect(screen.getByRole('region', { name: 'Nội dung' })).toHaveTextContent('1 mục');
    cleanup();

    h.items = ok([loose, item({ slug: 'b', title: 'B', type: 'lesson', group_label: 'Chương 1' })]);
    renderAt('/s/triet');
    expect(screen.getByRole('region', { name: 'Khác' })).toHaveTextContent('Bài lẻ');
    expect(screen.getByRole('region', { name: 'Chương 1' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Nội dung' })).not.toBeInTheDocument();
  });

  it('admin thấy mục nháp có nhãn và nút sửa', () => {
    h.auth = { ...h.auth, isAdmin: true };
    h.items = ok([item({ slug: 'd', title: 'Bản nháp', type: 'lesson', status: 'draft' })]);
    renderAt('/s/triet');
    const row = screen.getByText('Bản nháp').closest('li')!;
    expect(within(row).getByText('Nháp')).toBeInTheDocument();
    expect(within(row).getByRole('link', { name: 'Sửa: Bản nháp' })).toHaveAttribute(
      'href',
      '/admin/spaces/sp1?tab=items',
    );
  });

  it('slug viết hoa / thừa khoảng trắng: hỏi bằng slug chuẩn hoá rồi chuyển về URL chuẩn', () => {
    h.access = ok<SpaceAccess>({
      space: { ...space, visibility: 'password' },
      can_view: false,
      reason: 'need_password',
    });
    renderAt('/s/%20Triet%20/wiki?tab=x#top');
    expect(h.slugs[0]).toBe('triet');
    expect(screen.getByTestId('where')).toHaveTextContent('/s/triet/wiki?tab=x#top');
    expect(screen.getByRole('button', { name: 'Mở khoá' })).toBeInTheDocument();
  });

  it('không có mục → trạng thái rỗng', () => {
    renderAt('/s/triet');
    expect(screen.getByText('Chưa có mục nào')).toBeInTheDocument();
  });
});

describe('ItemPage', () => {
  it('mục link: nút mở liên kết, ghi "gần đây"', () => {
    h.items = ok([
      item({
        slug: 'wiki',
        title: 'Wikipedia',
        type: 'link',
        links: { url: 'https://vi.wikipedia.org/x', note_md: 'Đọc **mục 2**' },
      }),
    ]);
    renderAt('/s/triet/wiki');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Wikipedia');
    expect(screen.getByRole('link', { name: /Mở liên kết/ })).toHaveAttribute(
      'href',
      'https://vi.wikipedia.org/x',
    );
    expect(screen.getByText(/vi\.wikipedia\.org/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Triết học' })).toHaveAttribute('href', '/s/triet');
    expect(readRecent(null)[0]).toMatchObject({ spaceSlug: 'triet', itemSlug: 'wiki' });
  });

  it('tài khoản: "gần đây" ghi vào ngăn riêng, không vào ngăn khách', () => {
    h.auth = {
      ...h.auth,
      user: { id: 'u1' },
      isAnonymous: false,
      status: 'ready',
    } as typeof h.auth;
    h.items = ok([item({ slug: 'q', title: 'Bài học', type: 'lesson' })]);
    renderAt('/s/triet/q');
    expect(readRecent('u1')[0]).toMatchObject({ itemSlug: 'q' });
    expect(readRecent(null)).toEqual([]);
  });

  it('mục bài học → trình đọc bài học', async () => {
    h.items = ok([item({ slug: 'q', title: 'Bài học', type: 'lesson' })]);
    renderAt('/s/triet/q');
    expect(await screen.findByText('Trình đọc bài học q')).toBeInTheDocument();
  });

  it('không có mục → 404', () => {
    renderAt('/s/triet/khong-co');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Không tìm thấy trang');
  });
});
