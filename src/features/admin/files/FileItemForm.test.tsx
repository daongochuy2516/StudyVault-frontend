import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ItemFile, ItemFileDuplicate, UploadItemFileInput } from '../../../api/itemFiles';
import type { Item } from '../../../api/items';
import { ToastProvider } from '../../../components/ui';
import { FileItemForm } from './FileItemForm';

const h = vi.hoisted(() => ({
  current: null as ItemFile | null,
  duplicates: [] as ItemFileDuplicate[],
  dupSha: [] as (string | null | undefined)[],
  createAsync: vi.fn<(v: { kind: string; input: unknown }) => Promise<string>>(),
  uploadAsync: vi.fn<(v: UploadItemFileInput) => Promise<unknown>>(),
  updateAsync: vi.fn<(v: unknown) => Promise<void>>(),
  allowAsync: vi.fn<(allow: boolean) => Promise<unknown>>(),
  pages: 12 as number | null,
}));

vi.mock('../../../api/itemFiles', async (orig) => ({
  ...(await orig<typeof import('../../../api/itemFiles')>()),
  useItemFile: (id: string | undefined) => ({
    isPending: false,
    data: id ? h.current : undefined,
  }),
  useItemFileDuplicates: (sha: string | null | undefined) => {
    h.dupSha.push(sha);
    return { data: sha ? h.duplicates : undefined };
  },
  useCreateFileItem: () => ({ mutateAsync: h.createAsync, isPending: false }),
  useUploadItemFile: () => ({ mutateAsync: h.uploadAsync, isPending: false }),
  useItemFileMutations: () => ({
    setAllowDownload: { mutateAsync: h.allowAsync, isPending: false },
  }),
}));
vi.mock('../../../api/items', async (orig) => ({
  ...(await orig<typeof import('../../../api/items')>()),
  useItemMutations: () => ({ update: { mutateAsync: h.updateAsync, isPending: false } }),
}));
vi.mock('../../../api/content', async (orig) => ({
  ...(await orig<typeof import('../../../api/content')>()),
  sha256Hex: () => Promise.resolve('a'.repeat(64)),
}));
vi.mock('./fileChecks', async (orig) => ({
  ...(await orig<typeof import('./fileChecks')>()),
  countPdfPages: () => Promise.resolve(h.pages),
}));

const onClose = vi.fn<() => void>();

function renderForm(kind: 'pdf' | 'html', item: Item | null = null) {
  return render(
    <ToastProvider>
      <FileItemForm
        open
        onClose={onClose}
        spaceId="sp1"
        kind={kind}
        item={item}
        groupLabels={['Chương 1']}
      />
    </ToastProvider>,
  );
}

function fileInput(): HTMLInputElement {
  return document.querySelector('input[type="file"]')!;
}

const pdf = () => new File(['%PDF-1.7 nội dung'], 'De thi 2024.pdf', { type: 'application/pdf' });

beforeEach(() => {
  h.current = null;
  h.duplicates = [];
  h.dupSha = [];
  h.pages = 12;
  h.createAsync.mockReset().mockResolvedValue('new-id');
  h.uploadAsync.mockReset().mockResolvedValue({ itemFile: {}, previousCleaned: true });
  h.updateAsync.mockReset().mockResolvedValue();
  h.allowAsync.mockReset().mockResolvedValue({});
  onClose.mockReset();
});

describe('FileItemForm: PDF', () => {
  it('thiếu tiêu đề / file thì báo, không tạo mục', async () => {
    const user = userEvent.setup();
    renderForm('pdf');
    const dialog = screen.getByRole('dialog', { name: 'Thêm tài liệu PDF' });
    await user.click(within(dialog).getByRole('button', { name: 'Thêm mục' }));
    expect(within(dialog).getByText('Nhập tiêu đề.')).toBeVisible();
    expect(within(dialog).getByText('Chọn file để tải lên.')).toBeVisible();
    expect(h.createAsync).not.toHaveBeenCalled();
  });

  it('chọn file: đếm trang, kiểm trùng; lưu = tạo mục nháp rồi upload kèm sha256 / số trang', async () => {
    const user = userEvent.setup();
    renderForm('pdf');
    const dialog = screen.getByRole('dialog');
    await user.type(within(dialog).getByLabelText(/Tiêu đề/), 'Đề thi 2024');
    expect(within(dialog).getByLabelText(/Đường dẫn/)).toHaveValue('de-thi-2024');
    await user.upload(fileInput(), pdf());
    expect(await within(dialog).findByText(/Đã chọn: De thi 2024\.pdf .*· 12 trang/)).toBeVisible();
    expect(h.dupSha.at(-1)).toBe('a'.repeat(64));

    await user.click(within(dialog).getByRole('button', { name: 'Thêm mục' }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(h.createAsync).toHaveBeenCalledWith({
      kind: 'pdf',
      input: {
        title: 'Đề thi 2024',
        slug: 'de-thi-2024',
        summary: null,
        group_label: null,
        status: 'draft',
      },
    });
    const vars = h.uploadAsync.mock.calls[0]![0];
    expect(vars).toMatchObject({
      itemId: 'new-id',
      spaceId: 'sp1',
      kind: 'pdf',
      originalName: 'De thi 2024.pdf',
      pageCount: 12,
      sha256: 'a'.repeat(64),
      allowDownload: true,
    });
    expect(await screen.findByText('Đã thêm “Đề thi 2024”.')).toBeVisible();
  });

  it('sai loại file: báo ngay, không cho lưu', async () => {
    const user = userEvent.setup({ applyAccept: false });
    renderForm('pdf');
    await user.upload(fileInput(), new File(['x'], 'anh.png', { type: 'image/png' }));
    expect(await screen.findByText('Loại file này không được hỗ trợ.')).toBeVisible();
    await user.type(screen.getByLabelText(/Tiêu đề/), 'A');
    await user.click(screen.getByRole('button', { name: 'Thêm mục' }));
    expect(h.createAsync).not.toHaveBeenCalled();
  });

  it('trùng nội dung với mục khác trong không gian: cảnh báo (vẫn lưu được)', async () => {
    h.duplicates = [
      { item_id: 'old', space_id: 'sp1', title: 'Đề cũ', slug: 'de-cu', original_name: 'x.pdf' },
      { item_id: 'far', space_id: 'sp2', title: 'Không gian khác', slug: 'k', original_name: null },
    ];
    const user = userEvent.setup();
    renderForm('pdf');
    await user.upload(fileInput(), pdf());
    expect(
      await screen.findByText('File này trùng nội dung với mục đã có trong không gian: “Đề cũ”.'),
    ).toBeVisible();
    expect(screen.queryByText(/Không gian khác/)).not.toBeInTheDocument();
  });

  it('không đếm được trang: cảnh báo, page_count null', async () => {
    h.pages = null;
    const user = userEvent.setup();
    renderForm('pdf');
    await user.type(screen.getByLabelText(/Tiêu đề/), 'Đề khoá');
    await user.upload(fileInput(), pdf());
    expect(await screen.findByText(/Không đếm được số trang/)).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Thêm mục' }));
    await waitFor(() => expect(h.uploadAsync).toHaveBeenCalled());
    expect(h.uploadAsync.mock.calls[0]![0].pageCount).toBeNull();
  });

  it('upload hỏng sau khi đã tạo mục: giữ form, lần Lưu sau chỉ upload lại vào mục đó', async () => {
    const { ApiError } = await import('../../../api/errors');
    h.uploadAsync.mockRejectedValueOnce(new ApiError('network'));
    const user = userEvent.setup();
    renderForm('pdf');
    await user.type(screen.getByLabelText(/Tiêu đề/), 'Đề A');
    await user.upload(fileInput(), pdf());
    await screen.findByText(/12 trang/);
    await user.click(screen.getByRole('button', { name: 'Thêm mục' }));
    expect(await screen.findByText(/Đã tạo mục nhưng chưa tải được file/)).toBeVisible();
    expect(onClose).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(h.createAsync).toHaveBeenCalledTimes(1);
    expect(h.uploadAsync).toHaveBeenCalledTimes(2);
    expect(h.uploadAsync.mock.calls[1]![0].itemId).toBe('new-id');
  });

  it('thêm mục đã chọn xuất bản: tạo nháp, upload xong mới xuất bản; upload hỏng thì vẫn nháp', async () => {
    const { ApiError } = await import('../../../api/errors');
    h.uploadAsync.mockRejectedValueOnce(new ApiError('network'));
    const user = userEvent.setup();
    renderForm('pdf');
    await user.type(screen.getByLabelText(/Tiêu đề/), 'Đề B');
    await user.click(screen.getByRole('switch', { name: /Xuất bản/ }));
    await user.upload(fileInput(), pdf());
    await screen.findByText(/12 trang/);
    await user.click(screen.getByRole('button', { name: 'Thêm mục' }));
    expect(await screen.findByText(/Đã tạo mục nhưng chưa tải được file/)).toBeVisible();
    expect(h.createAsync.mock.calls[0]![0].input).toMatchObject({ status: 'draft' });
    expect(h.updateAsync).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    // Lần 2: mục đã có (nháp), sửa thông tin vẫn để nháp; upload xong mới đổi sang published.
    expect(h.updateAsync.mock.calls.at(-1)![0]).toEqual({
      id: 'new-id',
      patch: { status: 'published' },
    });
    expect(
      h.updateAsync.mock.calls.every(
        (c, i, all) => i === all.length - 1 || !JSON.stringify(c).includes('"published"'),
      ),
    ).toBe(true);
  });

  it('sửa mục có file: hiện file hiện tại; tắt cho tải về → chỉ gọi set allow_download', async () => {
    h.current = {
      item_id: 'it9',
      storage_path: 'sp1/it9/u-de.pdf',
      original_name: 'de.pdf',
      mime: 'application/pdf',
      size_bytes: 2048,
      sha256: null,
      page_count: 30,
      allow_download: true,
      created_at: '',
      updated_at: '',
    };
    const item = {
      id: 'it9',
      slug: 'de',
      title: 'Đề',
      type: 'pdf',
      status: 'published',
      summary: null,
      group_label: null,
    } as Item;
    const user = userEvent.setup();
    renderForm('pdf', item);
    expect(screen.getByRole('dialog', { name: 'Sửa mục PDF' })).toBeVisible();
    expect(screen.getByText(/File hiện tại: de\.pdf · 2 KB · 30 trang/)).toBeVisible();
    expect(screen.getByRole('button', { name: 'Thay file' })).toBeVisible();
    await user.click(screen.getByRole('switch', { name: /Cho tải PDF về/ }));
    await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(h.allowAsync).toHaveBeenCalledWith(false);
    expect(h.updateAsync).not.toHaveBeenCalled();
    expect(h.uploadAsync).not.toHaveBeenCalled();
  });
});

describe('FileItemForm: HTML', () => {
  it('cảnh báo tham chiếu file ngoài tương đối và bảng mã không phải UTF-8', async () => {
    const user = userEvent.setup();
    renderForm('html');
    expect(screen.getByRole('dialog', { name: 'Thêm trang HTML' })).toBeVisible();
    expect(screen.queryByRole('switch', { name: /Cho tải PDF về/ })).not.toBeInTheDocument();
    const html =
      '<html><head><meta charset="windows-1258"><link rel="stylesheet" href="style.css"></head>' +
      '<body><script src="x.js"></script></body></html>';
    await user.upload(fileInput(), new File([html], 'bai.html', { type: 'text/html' }));
    expect(await screen.findByText(/style\.css, x\.js\. Hãy nhúng chúng vào file\./)).toBeVisible();
    expect(screen.getByText(/Trang khai báo bảng mã “windows-1258”/)).toBeVisible();
  });

  it('trang tự chứa: không cảnh báo; lưu upload kiểu html, không gửi allowDownload', async () => {
    const user = userEvent.setup();
    renderForm('html');
    await user.type(screen.getByLabelText(/Tiêu đề/), 'Trang A');
    await user.upload(
      fileInput(),
      new File(['<html><body><p>Chào</p></body></html>'], 'a.html', { type: 'text/html' }),
    );
    await screen.findByText(/Đã chọn: a\.html/);
    expect(screen.queryByRole('listitem')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Thêm mục' }));
    await waitFor(() => expect(h.uploadAsync).toHaveBeenCalled());
    const vars = h.uploadAsync.mock.calls[0]![0];
    expect(vars.kind).toBe('html');
    expect(vars).not.toHaveProperty('allowDownload');
  });
});
