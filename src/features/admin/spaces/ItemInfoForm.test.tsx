import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../api/errors';
import type { Item } from '../../../api/items';
import { ToastProvider } from '../../../components/ui';
import { ItemInfoForm } from './ItemInfoForm';

const h = vi.hoisted(() => ({
  mutateAsync: vi.fn<(v: { id: string; patch: Record<string, unknown> }) => Promise<void>>(),
}));

vi.mock('../../../api/items', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../api/items')>();
  return {
    ...actual,
    useSpaceItems: () => ({
      data: [
        { id: 'i1', group_label: 'Giữa kỳ' },
        { id: 'i2', group_label: 'Cuối kỳ' },
      ],
    }),
    useItemMutations: () => ({ update: { mutateAsync: h.mutateAsync, isPending: false } }),
  };
});

const base = {
  id: 'i1',
  space_id: 'sp1',
  type: 'quiz',
  slug: 'trac-nghiem-giua-ky',
  title: 'Trắc nghiệm giữa kỳ 1',
  summary: null,
  group_label: 'Giữa kỳ',
  status: 'draft',
} as unknown as Item;

function renderForm(item: Item = base, onClose = vi.fn<() => void>()) {
  render(
    <ToastProvider>
      <ItemInfoForm open onClose={onClose} spaceId="sp1" item={item} />
    </ToastProvider>,
  );
  return onClose;
}

describe('ItemInfoForm: sửa tên / đường dẫn / nhóm của mục', () => {
  beforeEach(() => h.mutateAsync.mockReset().mockResolvedValue(undefined));

  it('hiện giá trị đang lưu, đổi tên rồi lưu gửi đủ bản vá và đóng hộp', async () => {
    const user = userEvent.setup();
    const onClose = renderForm();
    const title = screen.getByRole('textbox', { name: /Tiêu đề/ });
    expect(title).toHaveValue('Trắc nghiệm giữa kỳ 1');
    await user.clear(title);
    await user.type(title, '  Đề giữa kỳ  ');
    await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    expect(h.mutateAsync).toHaveBeenCalledWith({
      id: 'i1',
      patch: {
        title: 'Đề giữa kỳ',
        slug: 'trac-nghiem-giua-ky',
        summary: null,
        group_label: 'Giữa kỳ',
      },
    });
    expect(onClose).toHaveBeenCalled();
  });

  it('không đổi gì: đóng luôn, không gọi server', async () => {
    const user = userEvent.setup();
    const onClose = renderForm();
    await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    expect(h.mutateAsync).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalled();
  });

  it('tên trống: báo lỗi, không lưu', async () => {
    const user = userEvent.setup();
    renderForm();
    await user.clear(screen.getByRole('textbox', { name: /Tiêu đề/ }));
    await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    expect(h.mutateAsync).not.toHaveBeenCalled();
    expect(screen.getByRole('textbox', { name: /Tiêu đề/ })).toHaveAttribute(
      'aria-invalid',
      'true',
    );
  });

  it('đường dẫn trùng: báo ngay ở ô đường dẫn, hộp vẫn mở', async () => {
    h.mutateAsync.mockRejectedValueOnce(new ApiError('slug_taken', 409));
    const user = userEvent.setup();
    const onClose = renderForm();
    const slug = screen.getByRole('textbox', { name: /Đường dẫn/ });
    await user.clear(slug);
    await user.type(slug, 'de-khac');
    await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    expect(slug).toHaveAttribute('aria-invalid', 'true');
    expect(onClose).not.toHaveBeenCalled();
  });

  it('mục đang xuất bản: đổi đường dẫn thì nhắc link cũ sẽ hỏng', async () => {
    const user = userEvent.setup();
    renderForm({ ...base, status: 'published' } as Item);
    expect(screen.queryByText(/link cũ tới mục này/)).toBeNull();
    await user.type(screen.getByRole('textbox', { name: /Đường dẫn/ }), '-2');
    expect(screen.getByText(/link cũ tới mục này/)).toBeInTheDocument();
  });

  it('gợi ý nhóm đã có trong không gian, bấm để điền', async () => {
    const user = userEvent.setup();
    renderForm();
    await user.click(screen.getByRole('button', { name: 'Cuối kỳ' }));
    expect(screen.getByRole('textbox', { name: /Nhóm/ })).toHaveValue('Cuối kỳ');
  });
});
