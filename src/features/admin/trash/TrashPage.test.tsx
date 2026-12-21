import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../api/errors';
import type { DrainResult, TrashList } from '../../../api/trash';
import { ToastProvider } from '../../../components/ui';
import TrashPage from './TrashPage';
import { daysLeft, normalizeRestoreSlug, toTrashView } from './trashView';

const future = new Date(Date.now() + 20 * 86_400_000).toISOString();
const past = new Date(Date.now() - 86_400_000).toISOString();

const h = vi.hoisted(() => ({
  admin: false,
  data: null as unknown,
  restoreItem: vi.fn<(v: { id: string; slug?: string | null }) => Promise<unknown>>(),
  restoreSpace: vi.fn<(v: { id: string; slug?: string | null }) => Promise<unknown>>(),
  purgeItem: vi.fn<(id: string) => Promise<string[]>>(),
  purgeSpace: vi.fn<(id: string) => Promise<string[]>>(),
  drain: vi.fn<(v: undefined, opts?: { onSuccess?: (r: DrainResult) => void }) => void>(),
}));

vi.mock('../../../auth/AuthContext', () => ({ useAuth: () => ({ isAdmin: h.admin }) }));

vi.mock('../../../api/trash', () => ({
  useTrash: () => ({
    data: h.data,
    isPending: false,
    isError: false,
    isFetching: false,
    refetch: vi.fn<() => void>(),
  }),
  useTrashMutations: () => ({
    restoreItem: { mutateAsync: h.restoreItem, isPending: false },
    restoreSpace: { mutateAsync: h.restoreSpace, isPending: false },
    purgeItem: { mutateAsync: h.purgeItem, isPending: false },
    purgeSpace: { mutateAsync: h.purgeSpace, isPending: false },
  }),
  useDrainStorageGc: () => ({ mutate: h.drain }),
}));

const LIST: TrashList = {
  items: [
    {
      id: 'i1',
      slug: 'qa',
      title: 'Quiz A',
      type: 'quiz',
      status: 'published',
      space_id: 's1',
      space_slug: 'tr-a',
      space_title: 'Không gian A',
      deleted_at: new Date().toISOString(),
      deleted_by: 'u1',
      deleted_by_name: 'Huy',
      purge_at: future,
      question_count: 12,
    },
    {
      id: 'i2',
      slug: 'cu',
      title: 'Mục cũ',
      type: 'link',
      status: 'draft',
      space_id: 's1',
      space_slug: 'tr-a',
      space_title: 'Không gian A',
      deleted_at: past,
      deleted_by: null,
      deleted_by_name: null,
      purge_at: past,
      question_count: null,
    },
  ],
  spaces: [
    {
      id: 's9',
      slug: 'tr-c',
      title: 'Không gian C',
      visibility: 'public',
      status: 'published',
      deleted_at: past,
      deleted_by: 'u1',
      deleted_by_name: 'Huy',
      purge_at: future,
      item_count: 3,
    },
  ],
};

function UrlProbe() {
  const { search } = useLocation();
  return <output data-testid="url">{search}</output>;
}

function renderPage(url = '/admin/trash') {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <ToastProvider>
        <TrashPage />
        <UrlProbe />
      </ToastProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  h.admin = false;
  h.data = LIST;
  h.restoreItem.mockResolvedValue({ id: 'i1', slug: 'qa', space_id: 's1' });
  h.restoreSpace.mockResolvedValue({ id: 's9', slug: 'tr-c' });
  h.purgeItem.mockResolvedValue([]);
  h.purgeSpace.mockResolvedValue([]);
});

describe('trashView', () => {
  it('toTrashView: giá trị lạ về items', () => {
    expect(toTrashView(null)).toBe('items');
    expect(toTrashView('spaces')).toBe('spaces');
    expect(toTrashView('nope')).toBe('items');
  });

  it('daysLeft làm tròn lên, quá hạn = 0', () => {
    const now = new Date('2026-12-21T00:00:00Z');
    expect(daysLeft('2026-12-31T00:00:00Z', now)).toBe(10);
    expect(daysLeft('2026-12-21T01:00:00Z', now)).toBe(1);
    expect(daysLeft('2026-12-20T00:00:00Z', now)).toBe(0);
    expect(daysLeft('hỏng', now)).toBe(0);
  });

  it('normalizeRestoreSlug', () => {
    expect(normalizeRestoreSlug('  QA-Moi ')).toBe('qa-moi');
  });
});

describe('TrashPage', () => {
  it('liệt kê mục, người xoá, hạn xoá vĩnh viễn; mục quá hạn ghi chờ job', () => {
    renderPage();
    const list = screen.getByRole('list', { name: 'Mục trong thùng rác' });
    const rows = within(list).getAllByRole('listitem');
    expect(rows).toHaveLength(2);
    expect(within(rows[0]!).getByText('Quiz A')).toBeVisible();
    expect(within(rows[0]!).getByText('12 câu')).toBeVisible();
    expect(within(rows[0]!).getByRole('link', { name: 'Trong Không gian A' })).toHaveAttribute(
      'href',
      '/admin/spaces/s1?tab=items',
    );
    expect(within(rows[0]!).getByText(/^Huy xoá/)).toBeVisible();
    expect(within(rows[1]!).getByText(/Tài khoản đã xoá xoá/)).toBeVisible();
    expect(within(rows[1]!).getByText('Đã quá hạn, chờ job dọn')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Mục (2)' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('tab Không gian nằm trên URL', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByRole('button', { name: 'Không gian (1)' }));
    expect(screen.getByTestId('url')).toHaveTextContent('?view=spaces');
    const list = screen.getByRole('list', { name: 'Không gian trong thùng rác' });
    expect(within(list).getByText('Không gian C')).toBeVisible();
    expect(within(list).getByText('3 mục')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Mục (2)' }));
    expect(screen.getByTestId('url')).toHaveTextContent(/^$/);
  });

  it('trống: thông báo theo tab', () => {
    h.data = { items: [], spaces: [] };
    renderPage('/admin/trash?view=spaces');
    expect(screen.getByText('Không có không gian nào trong thùng rác')).toBeVisible();
  });

  it('khôi phục giữ slug cũ thì gửi null; đổi slug thì gửi slug mới', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByRole('button', { name: /^Khôi phục\s*“Quiz A”$/ }));
    let dialog = screen.getByRole('dialog');
    expect(within(dialog).getByRole('textbox', { name: /Slug khi khôi phục/ })).toHaveValue('qa');
    await user.click(within(dialog).getByRole('button', { name: 'Khôi phục' }));
    expect(h.restoreItem).toHaveBeenCalledWith({ id: 'i1', slug: null });
    expect(await screen.findByText('Đã khôi phục “Quiz A”.')).toBeVisible();

    await user.click(screen.getByRole('button', { name: /^Khôi phục\s*“Quiz A”$/ }));
    dialog = screen.getByRole('dialog');
    const input = within(dialog).getByRole('textbox', { name: /Slug khi khôi phục/ });
    await user.clear(input);
    await user.type(input, ' QA-Moi ');
    await user.click(within(dialog).getByRole('button', { name: 'Khôi phục' }));
    expect(h.restoreItem).toHaveBeenLastCalledWith({ id: 'i1', slug: 'qa-moi' });
  });

  it('khôi phục: slug sai dạng báo ngay; slug đang trong thùng rác báo dưới ô', async () => {
    h.restoreItem.mockRejectedValueOnce(new ApiError('slug_taken', 409, { detail: 'in_trash' }));
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByRole('button', { name: /^Khôi phục\s*“Quiz A”$/ }));
    const dialog = screen.getByRole('dialog');
    const input = within(dialog).getByRole('textbox', { name: /Slug khi khôi phục/ });
    await user.clear(input);
    await user.type(input, 'có dấu');
    await user.click(within(dialog).getByRole('button', { name: 'Khôi phục' }));
    expect(h.restoreItem).not.toHaveBeenCalled();

    await user.clear(input);
    await user.type(input, 'qb');
    await user.click(within(dialog).getByRole('button', { name: 'Khôi phục' }));
    expect(await within(dialog).findByText(/Slug đang nằm trong thùng rác/)).toBeVisible();
    expect(screen.getByRole('dialog')).toBeVisible();
  });

  it('khôi phục không gian gọi restoreSpace', async () => {
    const user = userEvent.setup();
    renderPage('/admin/trash?view=spaces');
    await user.click(screen.getByRole('button', { name: /^Khôi phục\s*“Không gian C”$/ }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Khôi phục' }));
    expect(h.restoreSpace).toHaveBeenCalledWith({ id: 's9', slug: null });
  });

  it('xoá vĩnh viễn phải gõ lại slug', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByRole('button', { name: 'Xoá vĩnh viễn “Quiz A”' }));
    const dialog = screen.getByRole('dialog');
    const confirm = within(dialog).getByRole('button', { name: 'Xoá vĩnh viễn' });
    expect(confirm).toBeDisabled();
    await user.type(within(dialog).getByRole('textbox'), 'qa');
    await user.click(confirm);
    expect(h.purgeItem).toHaveBeenCalledWith('i1');
    expect(await screen.findByText('Đã xoá vĩnh viễn “Quiz A”.')).toBeVisible();
    // Không phải admin: không dọn hàng đợi R2.
    expect(h.drain).not.toHaveBeenCalled();
  });

  it('admin: dọn hàng đợi R2 khi mở trang và sau khi xoá vĩnh viễn, báo số file', async () => {
    h.admin = true;
    h.drain.mockImplementation((_v, opts) => opts?.onSuccess?.({ deleted: 3, failed: 1 }));
    const user = userEvent.setup();
    renderPage('/admin/trash?view=spaces');
    expect(h.drain).toHaveBeenCalledTimes(1);
    expect(
      await screen.findByText('Đã dọn 3 file của nội dung đã xoá vĩnh viễn khỏi kho lưu trữ.'),
    ).toBeVisible();
    expect(screen.getByText(/Chưa dọn được 1 file/)).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Xoá vĩnh viễn “Không gian C”' }));
    const dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByRole('textbox'), 'tr-c');
    await user.click(within(dialog).getByRole('button', { name: 'Xoá vĩnh viễn' }));
    expect(h.purgeSpace).toHaveBeenCalledWith('s9');
    expect(h.drain).toHaveBeenCalledTimes(2);
  });
});
