import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Item, LinkItemInput } from '../../../api/items';
import { ToastProvider } from '../../../components/ui';
import { ItemsTab } from './ItemsTab';

const reorderMutate = vi.fn<(ids: string[], opts?: unknown) => void>();
const updateAsync = vi.fn<(vars: unknown) => Promise<void>>(() => Promise.resolve());
const removeAsync = vi.fn<(id: string) => Promise<string>>(() =>
  Promise.resolve('2027-01-20T00:00:00Z'),
);
const restoreAsync = vi.fn<(id: string) => Promise<unknown>>(() => Promise.resolve({}));
const saveLinkAsync = vi.fn<
  (vars: { itemId: string | null; input: LinkItemInput }) => Promise<unknown>
>(() => Promise.resolve('new-id'));

function makeItem(id: string, title: string, extra: Partial<Item> = {}): Item {
  return {
    id,
    title,
    slug: id,
    type: 'link',
    status: 'published',
    group_label: null,
    summary: null,
    space_id: 'sp1',
    sort_order: 0,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    created_by: null,
    deleted_at: null,
    deleted_by: null,
    links: { url: `https://example.com/${id}`, note_md: null },
    ...extra,
  };
}

const createQuizAsync = vi.fn<
  (input: { title: string; slug: string; group_label: string | null }) => Promise<string>
>(() => Promise.resolve('new-quiz'));

let items: Item[] = [];
let reorderPending = false;
let rights: { canEdit: boolean; canManage: boolean; canDuplicate: boolean } | undefined;

vi.mock('../../../api/spaces', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../api/spaces')>();
  return { ...actual, useSpaceRights: () => ({ data: rights }) };
});

vi.mock('../../../api/items', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../api/items')>();
  return {
    ...actual,
    useSpaceItems: () => ({
      data: items,
      isPending: false,
      isError: false,
      isFetching: false,
      refetch: vi.fn<() => void>(),
    }),
    useItemMutations: () => ({
      reorder: { mutate: reorderMutate, isPending: reorderPending },
      update: { mutateAsync: updateAsync, isPending: false },
      remove: { mutateAsync: removeAsync, isPending: false },
      restore: { mutateAsync: restoreAsync, isPending: false },
      saveLink: { mutateAsync: saveLinkAsync, isPending: false },
    }),
  };
});

vi.mock('../../../api/quizItems', () => ({
  useCreateQuizItem: () => ({ mutateAsync: createQuizAsync, isPending: false }),
}));

function renderTab() {
  // Hộp thoại nhân bản dùng mutation (cần QueryClient); truy vấn thật không chạy lại khi lỗi.
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={['/admin/spaces/sp1?tab=items']}>
        <ToastProvider>
          <Routes>
            <Route path="/admin/spaces/sp1" element={<ItemsTab spaceId="sp1" />} />
            <Route path="/admin/spaces/sp1/quiz/:itemId" element={<p>Trang soạn quiz</p>} />
          </Routes>
        </ToastProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  reorderPending = false;
  rights = { canEdit: true, canManage: true, canDuplicate: true };
  items = [
    makeItem('a', 'Mục A', { group_label: 'Chương 1' }),
    makeItem('b', 'Mục B', { status: 'draft' }),
    makeItem('c', 'Mục C', { type: 'quiz', quizzes: { question_count: 12 } }),
  ];
});

describe('ItemsTab', () => {
  it('nút lên/xuống gửi đủ danh sách id theo thứ tự mới', async () => {
    const user = userEvent.setup();
    renderTab();
    const rows = screen.getAllByRole('listitem');
    expect(within(rows[0]!).getByRole('button', { name: 'Chuyển lên' })).toBeDisabled();
    expect(within(rows[2]!).getByRole('button', { name: 'Chuyển xuống' })).toBeDisabled();

    await user.click(within(rows[0]!).getByRole('button', { name: 'Chuyển xuống' }));
    expect(reorderMutate).toHaveBeenCalledWith(['b', 'a', 'c'], expect.anything());

    await user.click(within(rows[2]!).getByRole('button', { name: 'Chuyển lên' }));
    expect(reorderMutate).toHaveBeenLastCalledWith(['a', 'c', 'b'], expect.anything());
  });

  it('đang lưu thứ tự: nút vẫn nhận focus nhưng không gửi thêm request', async () => {
    const user = userEvent.setup();
    reorderPending = true;
    renderTab();
    const rows = screen.getAllByRole('listitem');
    const down = within(rows[0]!).getByRole('button', { name: 'Chuyển xuống' });
    expect(down).toBeEnabled();
    expect(down).toHaveAttribute('aria-disabled', 'true');
    await user.click(down);
    expect(reorderMutate).not.toHaveBeenCalled();
  });

  it('bật/tắt xuất bản từng mục', async () => {
    const user = userEvent.setup();
    renderTab();
    const rows = screen.getAllByRole('listitem');
    await user.click(within(rows[1]!).getByRole('button', { name: 'Xuất bản mục' }));
    expect(updateAsync).toHaveBeenCalledWith({ id: 'b', patch: { status: 'published' } });
    await user.click(within(rows[0]!).getByRole('button', { name: 'Chuyển mục về nháp' }));
    expect(updateAsync).toHaveBeenLastCalledWith({ id: 'a', patch: { status: 'draft' } });
  });

  it('bật/tắt hai mục liền nhau: mục nào cũng có toast riêng', async () => {
    const user = userEvent.setup();
    const resolvers: (() => void)[] = [];
    const pending = () => new Promise<void>((resolve) => void resolvers.push(resolve));
    updateAsync.mockImplementationOnce(pending).mockImplementationOnce(pending);
    renderTab();
    const rows = screen.getAllByRole('listitem');
    await user.click(within(rows[1]!).getByRole('button', { name: 'Xuất bản mục' }));
    await user.click(within(rows[0]!).getByRole('button', { name: 'Chuyển mục về nháp' }));
    expect(updateAsync).toHaveBeenCalledTimes(2);
    // Cả hai đang chờ: nút của cả hai dòng cùng bận.
    expect(within(rows[0]!).getByRole('button', { name: 'Chuyển mục về nháp' })).toHaveAttribute(
      'aria-busy',
      'true',
    );
    expect(within(rows[1]!).getByRole('button', { name: 'Xuất bản mục' })).toHaveAttribute(
      'aria-busy',
      'true',
    );
    resolvers[0]!();
    resolvers[1]!();
    expect(await screen.findByText('Đã xuất bản “Mục B”.')).toBeVisible();
    expect(await screen.findByText('Đã chuyển “Mục A” về nháp.')).toBeVisible();
  });

  it('mục quiz: hiện số câu và nút Soạn dẫn tới trang soạn; mục PDF sửa bằng form', async () => {
    items.push(makeItem('d', 'Tài liệu', { type: 'pdf', links: null }));
    const user = userEvent.setup();
    renderTab();
    const rows = screen.getAllByRole('listitem');
    expect(within(rows[2]!).getByText('12 câu')).toBeVisible();
    expect(within(rows[3]!).getByRole('button', { name: 'Sửa mục' })).toBeEnabled();
    expect(within(rows[0]!).getByRole('button', { name: 'Sửa mục' })).toBeEnabled();
    await user.click(within(rows[2]!).getByRole('link', { name: /Soạn/ }));
    expect(screen.getByText('Trang soạn quiz')).toBeVisible();
  });

  it('thêm quiz: slug tự sinh, tạo xong mở trang soạn', async () => {
    const user = userEvent.setup();
    renderTab();
    await user.click(screen.getByRole('button', { name: 'Thêm mục' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: /Quiz/ }));

    const form = await screen.findByRole('dialog', { name: 'Thêm quiz' });
    await user.click(within(form).getByRole('button', { name: 'Tạo quiz' }));
    expect(within(form).getByText('Nhập tiêu đề.')).toBeVisible();
    expect(createQuizAsync).not.toHaveBeenCalled();

    await user.type(within(form).getByLabelText(/Tiêu đề/), 'Ôn tập giữa kỳ');
    expect(within(form).getByLabelText(/Đường dẫn/)).toHaveValue('on-tap-giua-ky');
    await user.click(within(form).getByRole('button', { name: 'Chương 1' }));
    await user.click(within(form).getByRole('button', { name: 'Tạo quiz' }));
    expect(createQuizAsync).toHaveBeenCalledWith({
      title: 'Ôn tập giữa kỳ',
      slug: 'on-tap-giua-ky',
      group_label: 'Chương 1',
    });
    expect(await screen.findByText('Trang soạn quiz')).toBeVisible();
  });

  it('thêm quiz: slug trùng báo ngay ở ô Đường dẫn', async () => {
    const { ApiError } = await import('../../../api/errors');
    createQuizAsync.mockRejectedValueOnce(new ApiError('slug_taken'));
    const user = userEvent.setup();
    renderTab();
    await user.click(screen.getByRole('button', { name: 'Thêm mục' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: /Quiz/ }));
    const form = await screen.findByRole('dialog', { name: 'Thêm quiz' });
    await user.type(within(form).getByLabelText(/Tiêu đề/), 'Mục A');
    await user.click(within(form).getByRole('button', { name: 'Tạo quiz' }));
    expect(await within(form).findByText(/Đường dẫn này đã có người dùng/)).toBeVisible();
  });

  it('thêm link: slug tự sinh, kiểm URL rồi lưu', async () => {
    const user = userEvent.setup();
    renderTab();
    await user.click(screen.getByRole('button', { name: 'Thêm mục' }));

    const picker = screen.getByRole('dialog');
    // Phase 4: mọi loại mục đều tạo được, không còn nhãn "Sắp có".
    expect(within(picker).queryByText('Sắp có')).not.toBeInTheDocument();
    expect(within(picker).getByRole('button', { name: /Quiz/ })).toBeEnabled();
    await user.click(within(picker).getByRole('button', { name: /Link/ }));

    const form = await screen.findByRole('dialog', { name: 'Thêm link' });
    await user.type(within(form).getByLabelText(/Tiêu đề/), 'Đề cương ôn tập');
    expect(within(form).getByLabelText(/Đường dẫn/)).toHaveValue('de-cuong-on-tap');

    await user.type(within(form).getByLabelText(/Địa chỉ link/), 'example.com');
    await user.click(within(form).getByRole('button', { name: 'Thêm link' }));
    expect(within(form).getByText('Link phải bắt đầu bằng http:// hoặc https://.')).toBeVisible();
    expect(saveLinkAsync).not.toHaveBeenCalled();

    // Bấm gợi ý nhóm đã có thay vì gõ lại.
    await user.click(within(form).getByRole('button', { name: 'Chương 1' }));
    const url = within(form).getByLabelText(/Địa chỉ link/);
    await user.clear(url);
    await user.type(url, 'https://example.com/de-cuong');
    await user.click(within(form).getByRole('button', { name: 'Thêm link' }));

    expect(saveLinkAsync).toHaveBeenCalledWith({
      itemId: null,
      input: {
        title: 'Đề cương ôn tập',
        slug: 'de-cuong-on-tap',
        url: 'https://example.com/de-cuong',
        summary: null,
        group_label: 'Chương 1',
        note_md: null,
        status: 'draft',
      },
    });
  });

  it('sửa link: điền sẵn dữ liệu, slug không tự đổi theo tiêu đề', async () => {
    const user = userEvent.setup();
    renderTab();
    const rows = screen.getAllByRole('listitem');
    await user.click(within(rows[0]!).getByRole('button', { name: 'Sửa mục' }));
    const form = await screen.findByRole('dialog', { name: 'Sửa link' });
    expect(within(form).getByLabelText(/Địa chỉ link/)).toHaveValue('https://example.com/a');
    await user.type(within(form).getByLabelText(/Tiêu đề/), ' mới');
    expect(within(form).getByLabelText(/Đường dẫn/)).toHaveValue('a');
    await user.click(within(form).getByRole('button', { name: 'Lưu thay đổi' }));
    expect(saveLinkAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        itemId: 'a',
        input: expect.objectContaining({ title: 'Mục A mới', slug: 'a', status: 'published' }),
      }),
    );
  });

  it('link viết hoa scheme: viết thường trước khi gửi (check DB phân biệt hoa thường)', async () => {
    const user = userEvent.setup();
    renderTab();
    const rows = screen.getAllByRole('listitem');
    await user.click(within(rows[0]!).getByRole('button', { name: 'Sửa mục' }));
    const form = await screen.findByRole('dialog', { name: 'Sửa link' });
    const url = within(form).getByLabelText(/Địa chỉ link/);
    await user.clear(url);
    await user.type(url, ' HTTPS://Example.com/Tai-Lieu ');
    await user.click(within(form).getByRole('button', { name: 'Lưu thay đổi' }));
    expect(saveLinkAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        input: expect.objectContaining({ url: 'https://Example.com/Tai-Lieu' }),
      }),
    );
  });

  it('xoá mục = chuyển vào thùng rác ngay, thanh Hoàn tác khôi phục lại', async () => {
    const user = userEvent.setup();
    renderTab();
    const rows = screen.getAllByRole('listitem');
    await user.click(
      within(rows[1]!).getByRole('button', { name: 'Chuyển “Mục B” vào thùng rác' }),
    );
    // Không hỏi lại (còn khôi phục được): gọi trash_item luôn.
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(removeAsync).toHaveBeenCalledWith('b');
    const bar = await screen.findByRole('region', { name: 'Hoàn tác xoá' });
    expect(within(bar).getByText('Đã chuyển “Mục B” vào thùng rác.')).toBeVisible();
    await user.click(within(bar).getByRole('button', { name: 'Hoàn tác' }));
    expect(restoreAsync).toHaveBeenCalledWith('b');
    expect(await screen.findByText('Đã hoàn tác: “Mục B” quay lại không gian.')).toBeVisible();
    expect(screen.queryByRole('region', { name: 'Hoàn tác xoá' })).toBeNull();
  });

  it('chuyển vào thùng rác lỗi: báo lỗi, không hiện thanh Hoàn tác', async () => {
    const { ApiError } = await import('../../../api/errors');
    removeAsync.mockRejectedValueOnce(new ApiError('in_trash'));
    const user = userEvent.setup();
    renderTab();
    const rows = screen.getAllByRole('listitem');
    await user.click(
      within(rows[0]!).getByRole('button', { name: 'Chuyển “Mục A” vào thùng rác' }),
    );
    expect(
      await screen.findByText('Nội dung này đang nằm trong thùng rác. Khôi phục trước khi sửa.'),
    ).toBeVisible();
    expect(screen.queryByRole('region', { name: 'Hoàn tác xoá' })).toBeNull();
  });
  it('nút nhân bản theo can_duplicate_space: hiện khi được, ẩn khi công tắc tắt / chưa biết quyền', async () => {
    const view = renderTab();
    expect(screen.getByRole('button', { name: 'Nhân bản “Mục A”' })).toBeVisible();
    view.unmount();

    rights = { canEdit: true, canManage: false, canDuplicate: false };
    const off = renderTab();
    expect(screen.queryByRole('button', { name: /^Nhân bản/ })).toBeNull();
    off.unmount();

    rights = undefined;
    renderTab();
    expect(screen.queryByRole('button', { name: /^Nhân bản/ })).toBeNull();
  });

  it('người cùng sửa khi công tắc bật: mở được hộp thoại nhân bản', async () => {
    const user = userEvent.setup();
    rights = { canEdit: true, canManage: false, canDuplicate: true };
    renderTab();
    await user.click(screen.getByRole('button', { name: 'Nhân bản “Mục B”' }));
    expect(await screen.findByRole('dialog', { name: 'Nhân bản mục' })).toBeVisible();
  });
});
