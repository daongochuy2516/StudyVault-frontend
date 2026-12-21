import { beforeEach, describe, expect, it, vi } from 'vitest';
import { errorKey } from './errors';
import {
  deleteItemWithFiles,
  findItemFilesBySha256,
  getItemFile,
  itemFileKind,
  setAllowDownload,
  uploadItemFile,
  type ItemFile,
} from './itemFiles';
import { createFakeDb, type FakeHandlers } from './testing';

const fake = vi.hoisted(() => ({ client: null as unknown }));
vi.mock('./client', () => ({ db: () => fake.client }));

type FilesModule = typeof import('./files');
const files = vi.hoisted(() => ({
  uploadFile: vi.fn<FilesModule['uploadFile']>(async (_area, path) => ({ path, publicUrl: null })),
  deleteFilesQuietly: vi.fn<FilesModule['deleteFilesQuietly']>(async () => true),
  signDownloads: vi.fn<FilesModule['signDownloads']>(async (paths) =>
    Object.fromEntries(paths.map((p) => [p, `https://files.test/${p}`])),
  ),
}));
vi.mock('./files', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./files')>()),
  ...files,
}));

function setup(handlers: FakeHandlers) {
  const f = createFakeDb(handlers);
  fake.client = f.client;
  return f;
}

const SPACE = '22222222-2222-4222-8222-222222222222';
const ITEM = '44444444-4444-4444-8444-444444444444';
const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';

function fileRow(over: Partial<ItemFile> = {}): ItemFile {
  return {
    item_id: ITEM,
    storage_path: `${SPACE}/${ITEM}/u-a.pdf`,
    original_name: 'a.pdf',
    mime: 'application/pdf',
    size_bytes: 3,
    sha256: null,
    page_count: 2,
    allow_download: true,
    created_at: '2026-12-21T00:00:00+00:00',
    updated_at: '2026-12-21T00:00:00+00:00',
    ...over,
  };
}

beforeEach(() => {
  files.uploadFile.mockClear();
  files.deleteFilesQuietly.mockClear();
});

describe('đọc', () => {
  it('getItemFile: chưa có dòng → null', async () => {
    const f = setup({ from: () => ({ data: null }) });
    expect(await getItemFile(ITEM)).toBeNull();
    expect(f.queries[0]?.ops).toEqual([['select', '*'], ['eq', 'item_id', ITEM], ['maybeSingle']]);
  });

  it('findItemFilesBySha256 chuẩn hoá quan hệ items (object hoặc mảng)', async () => {
    setup({
      from: () => ({
        data: [
          {
            item_id: 'i1',
            original_name: 'a.pdf',
            items: { title: 'A', slug: 'a', space_id: 's' },
          },
          { item_id: 'i2', original_name: null, items: [{ title: 'B', slug: 'b', space_id: 's' }] },
          { item_id: 'i3', original_name: null, items: null },
        ],
      }),
    });
    expect(await findItemFilesBySha256('f'.repeat(64))).toEqual([
      { item_id: 'i1', original_name: 'a.pdf', title: 'A', slug: 'a', space_id: 's' },
      { item_id: 'i2', original_name: null, title: 'B', slug: 'b', space_id: 's' },
      { item_id: 'i3', original_name: null, title: null, slug: null, space_id: null },
    ]);
  });

  it('itemFileKind theo type, octet-stream / thiếu type thì theo đuôi', () => {
    expect(itemFileKind(new Blob(['x'], { type: 'application/pdf' }))).toBe('pdf');
    expect(itemFileKind(new Blob(['x'], { type: 'text/html; charset=utf-8' }))).toBe('html');
    expect(itemFileKind(new Blob(['x']), 'trang.HTM')).toBe('html');
    expect(itemFileKind(new Blob(['x'], { type: 'application/octet-stream' }), 'a.pdf')).toBe(
      'pdf',
    );
    expect(itemFileKind(new Blob(['x'], { type: 'image/png' }), 'a.pdf')).toBeNull();
  });
});

describe('uploadItemFile', () => {
  it('upload → set_item_file → xoá file cũ', async () => {
    const f = setup({
      rpc: (_fn, args) => ({
        data: {
          item_file: fileRow({
            storage_path: (args.p_file as { storage_path: string }).storage_path,
          }),
          previous_path: `${SPACE}/${ITEM}/old-a.pdf`,
        },
      }),
    });
    const file = new File(['abc'], 'Giáo trình.pdf', { type: 'application/pdf' });
    const r = await uploadItemFile({
      itemId: ITEM,
      spaceId: SPACE,
      kind: 'pdf',
      file,
      pageCount: 2,
    });

    const [area, path, blob] = files.uploadFile.mock.calls[0]! as unknown as [string, string, Blob];
    expect(area).toBe('content');
    expect(path).toMatch(new RegExp(`^${SPACE}/${ITEM}/${UUID}-giao-trinh\\.pdf$`));
    expect(blob.type).toBe('application/pdf');
    expect(f.rpcCalls[0]).toEqual({
      fn: 'set_item_file',
      args: {
        p_item_id: ITEM,
        p_file: {
          storage_path: path,
          mime: 'application/pdf',
          size_bytes: 3,
          original_name: 'Giáo trình.pdf',
          sha256: 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
          page_count: 2,
        },
      },
    });
    expect(files.deleteFilesQuietly).toHaveBeenCalledWith('content', [
      `${SPACE}/${ITEM}/old-a.pdf`,
    ]);
    expect(r.previousCleaned).toBe(true);
    expect(r.itemFile.storage_path).toBe(path);
  });

  it('HTML: kiểu ép thành text/html, page_count null, allow_download gửi khi có', async () => {
    const f = setup({
      rpc: () => ({
        data: { item_file: fileRow({ mime: 'text/html', page_count: null }), previous_path: null },
      }),
    });
    await uploadItemFile({
      itemId: ITEM,
      spaceId: SPACE,
      kind: 'html',
      file: new File(['<p>x</p>'], 'trang.html', { type: '' }),
      allowDownload: false,
      sha256: null,
    });
    const [, , blob] = files.uploadFile.mock.calls[0]! as unknown as [string, string, Blob];
    expect(blob.type).toBe('text/html');
    expect(f.rpcCalls[0]?.args.p_file).toMatchObject({
      mime: 'text/html',
      page_count: null,
      sha256: null,
      allow_download: false,
    });
    expect(files.deleteFilesQuietly).not.toHaveBeenCalled();
  });

  it('set_item_file lỗi → xoá file vừa upload, ném lỗi gốc', async () => {
    setup({ rpc: () => ({ error: { code: 'P0001', message: 'item_type_mismatch' } }) });
    const err = await uploadItemFile({
      itemId: ITEM,
      spaceId: SPACE,
      kind: 'pdf',
      file: new File(['abc'], 'a.pdf', { type: 'application/pdf' }),
    }).catch((e: unknown) => e);
    expect(errorKey(err)).toBe('error.itemTypeMismatch');
    const [, path] = files.uploadFile.mock.calls[0]! as unknown as [string, string];
    expect(files.deleteFilesQuietly).toHaveBeenCalledWith('content', [path]);
  });

  it('mất mạng sau set_item_file: dòng đã trỏ tới file mới → coi như xong, không xoá', async () => {
    let saved: string | null = null;
    setup({
      rpc: (_fn, args) => {
        saved = (args.p_file as { storage_path: string }).storage_path;
        return { error: { message: 'TypeError: Failed to fetch' } };
      },
      from: () => ({ data: fileRow({ storage_path: saved! }) }),
    });
    const r = await uploadItemFile({
      itemId: ITEM,
      spaceId: SPACE,
      kind: 'pdf',
      file: new File(['abc'], 'a.pdf', { type: 'application/pdf' }),
    });
    expect(r.itemFile.storage_path).toBe(saved);
    expect(r.previousCleaned).toBe(false);
    expect(files.deleteFilesQuietly).not.toHaveBeenCalled();
  });

  it('mất mạng: dòng chưa đổi → xoá file vừa upload; đọc lại cũng lỗi → giữ file', async () => {
    setup({
      rpc: () => ({ error: { message: 'TypeError: Failed to fetch' } }),
      from: () => ({ data: fileRow() }),
    });
    const input = {
      itemId: ITEM,
      spaceId: SPACE,
      kind: 'pdf' as const,
      file: new File(['abc'], 'a.pdf', { type: 'application/pdf' }),
    };
    await expect(uploadItemFile(input)).rejects.toMatchObject({ code: 'network' });
    const [, path] = files.uploadFile.mock.calls[0]! as unknown as [string, string];
    expect(files.deleteFilesQuietly).toHaveBeenCalledWith('content', [path]);

    files.deleteFilesQuietly.mockClear();
    setup({
      rpc: () => ({ error: { message: 'TypeError: Failed to fetch' } }),
      from: () => ({ error: { message: 'TypeError: Failed to fetch' } }),
    });
    await expect(uploadItemFile(input)).rejects.toMatchObject({ code: 'network' });
    expect(files.deleteFilesQuietly).not.toHaveBeenCalled();
  });

  it('kiểm loại / cỡ ở client', async () => {
    setup({});
    await expect(
      uploadItemFile({
        itemId: ITEM,
        spaceId: SPACE,
        kind: 'pdf',
        file: new File(['x'], 'a.html', { type: 'text/html' }),
      }),
    ).rejects.toMatchObject({ code: 'unsupported_type' });
    await expect(
      uploadItemFile({
        itemId: ITEM,
        spaceId: SPACE,
        kind: 'html',
        file: new File([new Uint8Array(10 * 1024 * 1024 + 1)], 'a.html', { type: 'text/html' }),
      }),
    ).rejects.toMatchObject({ code: 'too_large' });
    expect(files.uploadFile).not.toHaveBeenCalled();
  });
});

describe('setAllowDownload / deleteItemWithFiles', () => {
  it('setAllowDownload chỉ gửi allow_download', async () => {
    const f = setup({
      rpc: () => ({ data: { item_file: fileRow({ allow_download: false }), previous_path: null } }),
    });
    expect((await setAllowDownload(ITEM, false)).allow_download).toBe(false);
    expect(f.rpcCalls[0]?.args).toEqual({ p_item_id: ITEM, p_file: { allow_download: false } });
  });

  it('gom đường dẫn trước, xoá mục, rồi dọn R2', async () => {
    const order: string[] = [];
    setup({
      from: (q) => {
        const op = q.ops[0]?.[0];
        order.push(`${q.table}:${op}`);
        if (q.table === 'item_files') return { data: [{ storage_path: 'p/file' }] };
        if (q.table === 'assets') return { data: [{ storage_path: 'p/img' }] };
        return { count: 1 };
      },
    });
    files.deleteFilesQuietly.mockImplementationOnce(async () => {
      order.push('r2');
      return true;
    });
    expect(await deleteItemWithFiles(ITEM)).toEqual({ cleaned: true });
    expect(order).toEqual(['item_files:select', 'assets:select', 'items:delete', 'r2']);
    expect(files.deleteFilesQuietly).toHaveBeenCalledWith('content', ['p/file', 'p/img']);
  });
});
