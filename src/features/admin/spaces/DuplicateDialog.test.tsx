import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../api/errors';
import type { FailedFileCopy, FileCopyPair } from '../../../api/files';
import { ToastProvider } from '../../../components/ui';
import { DuplicateDialog, type DuplicateSource } from './DuplicateDialog';

type CopyVars = {
  pairs: readonly FileCopyPair[];
  onProgress?: (done: number, total: number) => void;
};

const m = vi.hoisted(() => ({
  dupItem: vi.fn<(v: unknown) => Promise<unknown>>(),
  dupSpace: vi.fn<(v: unknown) => Promise<unknown>>(),
  copy: vi.fn<(v: CopyVars) => Promise<FailedFileCopy[]>>(),
  spaces: { current: null as unknown },
  rights: { current: null as unknown },
}));

const SPACES_OK = {
  data: [
    { id: 'sp1', title: 'Triết học', slug: 'triet' },
    { id: 'sp2', title: 'Toán', slug: 'toan' },
  ],
  isPending: false,
  isError: false,
  error: null,
};

vi.mock('../../../api/duplicate', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../api/duplicate')>();
  return {
    ...actual,
    useDuplicateItem: () => ({ mutateAsync: m.dupItem, isPending: false }),
    useDuplicateSpace: () => ({ mutateAsync: m.dupSpace, isPending: false }),
  };
});

vi.mock('../../../api/files', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../api/files')>();
  return { ...actual, useCopyFiles: () => ({ mutateAsync: m.copy, isPending: false }) };
});

vi.mock('../../../api/spaces', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../api/spaces')>();
  return {
    ...actual,
    useAdminSpaces: () => m.spaces.current,
    useSpaceRights: () => m.rights.current,
  };
});

const ITEM: DuplicateSource = {
  kind: 'item',
  spaceId: 'sp1',
  item: { id: 'i1', title: 'Đề 1', slug: 'de-1' },
};
const SPACE: DuplicateSource = {
  kind: 'space',
  space: { id: 'sp1', title: 'Triết học', slug: 'triet' },
};

const PAIRS: FileCopyPair[] = [
  { from: 'sp1/i1/a-hinh.png', to: 'sp2/n1/b-hinh.png', area: 'content' },
  { from: 'sp1/i1/c-de.pdf', to: 'sp2/n1/d-de.pdf', area: 'content' },
];

function renderDialog(source: DuplicateSource) {
  const onClose = vi.fn<() => void>();
  const onDone = vi.fn<(d: unknown) => void>();
  render(
    <ToastProvider>
      <DuplicateDialog open onClose={onClose} source={source} onDone={onDone} />
    </ToastProvider>,
  );
  return { onClose, onDone };
}

beforeEach(() => {
  m.dupItem.mockReset();
  m.dupSpace.mockReset();
  m.copy.mockReset();
  m.spaces.current = SPACES_OK;
  m.rights.current = { data: { canEdit: true, canManage: true, canDuplicate: true } };
});

describe('DuplicateDialog', () => {
  it('công tắc "Cho phép nhân bản" bật: người cùng sửa chép được sang không gian khác (025)', async () => {
    const user = userEvent.setup();
    m.rights.current = { data: { canEdit: true, canManage: false, canDuplicate: true } };
    m.dupItem.mockResolvedValue({
      item_id: 'n1',
      space_id: 'sp2',
      slug: 'de-1-ban-sao',
      file_copies: [],
    });
    renderDialog(ITEM);

    expect(screen.queryByRole('alert')).toBeNull();
    await user.click(screen.getByRole('combobox', { name: 'Chép vào không gian' }));
    await user.click(screen.getByRole('option', { name: /Toán/ }));
    await user.click(screen.getByRole('button', { name: 'Nhân bản' }));
    await waitFor(() => expect(m.dupItem).toHaveBeenCalled());
    expect(m.dupItem.mock.calls[0]![0]).toMatchObject({ itemId: 'i1', targetSpaceId: 'sp2' });
  });

  it('công tắc tắt (không có quyền nhân bản): báo trong hộp thoại, khoá nút Nhân bản', async () => {
    const user = userEvent.setup();
    m.rights.current = { data: { canEdit: true, canManage: false, canDuplicate: false } };
    renderDialog(ITEM);

    expect(screen.getByRole('alert')).toHaveTextContent(/đang tắt “Cho phép nhân bản”/);
    const submit = screen.getByRole('button', { name: 'Nhân bản' });
    expect(submit).toBeDisabled();
    await user.click(screen.getByRole('combobox', { name: 'Chép vào không gian' }));
    expect(screen.queryByRole('option', { name: /Toán/ })).toBeNull();
    expect(m.dupItem).not.toHaveBeenCalled();
  });

  it('server từ chối duplicate_disabled (quyền đã cache cũ): báo trong hộp thoại, không toast chung', async () => {
    const user = userEvent.setup();
    m.dupSpace.mockRejectedValue(
      new ApiError('forbidden', undefined, { detail: 'duplicate_disabled' }),
    );
    const { onClose } = renderDialog(SPACE);
    await user.click(screen.getByRole('button', { name: 'Nhân bản' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/Cho phép nhân bản/);
    expect(screen.getByRole('button', { name: 'Nhân bản' })).toBeDisabled();
    expect(onClose).not.toHaveBeenCalled();
    expect(m.dupSpace).toHaveBeenCalledTimes(1);
  });

  it('điền sẵn tiêu đề "(bản sao)" và slug "-ban-sao"; nhân bản sang không gian khác rồi chép file', async () => {
    const user = userEvent.setup();
    m.dupItem.mockResolvedValue({
      item_id: 'n1',
      space_id: 'sp2',
      slug: 'de-1-ban-sao',
      file_copies: PAIRS,
    });
    m.copy.mockResolvedValue([]);
    const { onClose, onDone } = renderDialog(ITEM);

    expect(screen.getByLabelText(/Tiêu đề bản sao/)).toHaveValue('Đề 1 (bản sao)');
    expect(screen.getByLabelText(/Slug bản sao/)).toHaveValue('de-1-ban-sao');

    await user.click(screen.getByRole('combobox', { name: 'Chép vào không gian' }));
    await user.click(screen.getByRole('option', { name: /Toán/ }));
    await user.click(screen.getByRole('button', { name: 'Nhân bản' }));

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(m.dupItem).toHaveBeenCalledWith({
      itemId: 'i1',
      targetSpaceId: 'sp2',
      slug: 'de-1-ban-sao',
      title: 'Đề 1 (bản sao)',
    });
    expect(m.copy.mock.calls[0]![0].pairs).toEqual(PAIRS);
    expect(onDone).toHaveBeenCalledWith({ kind: 'item', id: 'n1', spaceId: 'sp2' });
    expect(await screen.findByText('Đã nhân bản “Đề 1 (bản sao)” sang “Toán”.')).toBeVisible();
  });

  it('chép lỗi một phần: giữ cặp lỗi, "Chép lại file" chỉ chép các cặp đó', async () => {
    const user = userEvent.setup();
    m.dupItem.mockResolvedValue({
      item_id: 'n1',
      space_id: 'sp1',
      slug: 'de-1-ban-sao',
      file_copies: PAIRS,
    });
    m.copy.mockResolvedValueOnce([{ ...PAIRS[1]!, error: 'network' }]).mockResolvedValueOnce([]);
    const { onClose } = renderDialog(ITEM);

    await user.click(screen.getByRole('button', { name: 'Nhân bản' }));
    expect(await screen.findByText('Còn 1 file chưa chép được')).toBeVisible();
    expect(screen.getByText('c-de.pdf')).toBeVisible();
    expect(onClose).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Chép lại file' }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(m.copy.mock.calls[1]![0].pairs).toEqual([{ ...PAIRS[1]!, error: 'network' }]);
  });

  it('slug đã có: báo ngay ở ô slug, không đóng hộp thoại', async () => {
    const user = userEvent.setup();
    m.dupItem.mockRejectedValue(new ApiError('slug_taken'));
    const { onClose } = renderDialog(ITEM);
    await user.click(screen.getByRole('button', { name: 'Nhân bản' }));
    expect(
      await screen.findByText('Đường dẫn này đã có người dùng. Chọn đường dẫn khác.'),
    ).toBeVisible();
    expect(onClose).not.toHaveBeenCalled();
    expect(m.copy).not.toHaveBeenCalled();
  });

  it('ảnh trùng tên khác nội dung: liệt kê tên ảnh', async () => {
    const user = userEvent.setup();
    m.dupItem.mockRejectedValue(
      new ApiError('asset_name_conflict', undefined, { detail: 'chung.png,logo.png' }),
    );
    renderDialog(ITEM);
    await user.click(screen.getByRole('button', { name: 'Nhân bản' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('chung.png, logo.png');
  });

  it('nhân bản không gian: không có ô chọn đích, mở không gian mới khi xong', async () => {
    const user = userEvent.setup();
    m.dupSpace.mockResolvedValue({
      space_id: 'sp9',
      slug: 'triet-ban-sao',
      item_count: 2,
      file_copies: [],
    });
    const { onDone } = renderDialog(SPACE);
    expect(screen.queryByRole('combobox', { name: 'Chép vào không gian' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Nhân bản' }));
    await waitFor(() =>
      expect(onDone).toHaveBeenCalledWith({ kind: 'space', id: 'sp9', spaceId: 'sp9' }),
    );
    expect(m.dupSpace).toHaveBeenCalledWith({
      spaceId: 'sp1',
      slug: 'triet-ban-sao',
      title: 'Triết học (bản sao)',
    });
    expect(m.copy).not.toHaveBeenCalled();
  });

  it('đóng khi còn file lỗi: nút nói rõ bỏ qua file lỗi, vẫn báo bản sao đã tạo', async () => {
    const user = userEvent.setup();
    m.dupItem.mockResolvedValue({
      item_id: 'n1',
      space_id: 'sp1',
      slug: 'de-1-ban-sao',
      file_copies: PAIRS,
    });
    m.copy.mockResolvedValue([{ ...PAIRS[0]!, error: 'copy_failed' }]);
    const { onClose, onDone } = renderDialog(ITEM);

    await user.click(screen.getByRole('button', { name: 'Nhân bản' }));
    expect(await screen.findByText(/danh sách này không được giữ/)).toBeVisible();
    expect(screen.queryByRole('button', { name: /để sau/ })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Đóng, bỏ qua file lỗi' }));
    expect(onDone).toHaveBeenCalledWith({ kind: 'item', id: 'n1', spaceId: 'sp1' });
    expect(onClose).toHaveBeenCalled();
    expect(m.copy).toHaveBeenCalledTimes(1);
  });

  it('không tải được danh sách không gian: báo lỗi, vẫn nhân bản được trong không gian này', async () => {
    const user = userEvent.setup();
    m.spaces.current = {
      data: undefined,
      isPending: false,
      isError: true,
      error: new ApiError('network'),
    };
    m.dupItem.mockResolvedValue({
      item_id: 'n1',
      space_id: 'sp1',
      slug: 'de-1-ban-sao',
      file_copies: [],
    });
    const { onClose } = renderDialog(ITEM);

    expect(screen.getByText(/Không tải được danh sách không gian/)).toBeVisible();
    expect(screen.queryByText('Đang tải danh sách không gian…')).toBeNull();
    expect(screen.getByRole('combobox', { name: 'Chép vào không gian' })).toHaveTextContent(
      'Không gian này',
    );
    await user.click(screen.getByRole('button', { name: 'Nhân bản' }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(m.dupItem).toHaveBeenCalledWith(expect.objectContaining({ targetSpaceId: 'sp1' }));
  });
});
