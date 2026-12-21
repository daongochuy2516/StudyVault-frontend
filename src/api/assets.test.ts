import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  assetMime,
  assetNameFromFileName,
  assetsUsableBy,
  deleteAssets,
  findAssetBySha256,
  listSpaceAssets,
  renameAsset,
  uniqueAssetName,
  uploadAsset,
  type Asset,
} from './assets';
import { errorKey } from './errors';
import { createFakeDb, type FakeHandlers } from './testing';

const fake = vi.hoisted(() => ({ client: null as unknown }));
vi.mock('./client', () => ({ db: () => fake.client }));

type FilesModule = typeof import('./files');
const files = vi.hoisted(() => ({
  uploadFile: vi.fn<FilesModule['uploadFile']>(async (_area, path) => ({ path, publicUrl: null })),
  deleteFilesQuietly: vi.fn<FilesModule['deleteFilesQuietly']>(async () => true),
}));
vi.mock('./files', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./files')>()),
  uploadFile: files.uploadFile,
  deleteFilesQuietly: files.deleteFilesQuietly,
}));

function setup(handlers: FakeHandlers) {
  const f = createFakeDb(handlers);
  fake.client = f.client;
  return f;
}

const SPACE = '22222222-2222-4222-8222-222222222222';
const ITEM = '33333333-3333-4333-8333-333333333333';
const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';

function assetRow(over: Partial<Asset> = {}): Asset {
  return {
    id: 'a1',
    space_id: SPACE,
    item_id: null,
    name: 'hinh.png',
    storage_path: `${SPACE}/_shared/u-hinh.png`,
    mime: 'image/png',
    size_bytes: 3,
    width: null,
    height: null,
    sha256: null,
    created_by: null,
    created_at: '2026-12-21T00:00:00+00:00',
    updated_at: '2026-12-21T00:00:00+00:00',
    ...over,
  };
}

beforeEach(() => {
  files.uploadFile.mockClear();
  files.deleteFilesQuietly.mockClear();
});

describe('tên asset', () => {
  it('assetNameFromFileName bỏ dấu, chữ thường, khớp ASSET_NAME_RE', () => {
    expect(assetNameFromFileName('Sơ đồ 1.PNG')).toBe('so-do-1.png');
    expect(assetNameFromFileName('__ảnh.webp')).toBe('anh.webp');
    expect(assetNameFromFileName('...')).toBe('file');
  });

  it('uniqueAssetName thêm hậu tố số', () => {
    expect(uniqueAssetName('hinh.png', [])).toBe('hinh.png');
    expect(uniqueAssetName('hinh.png', ['hinh.png', 'hinh-2.png'])).toBe('hinh-3.png');
    expect(uniqueAssetName('readme', ['readme'])).toBe('readme-2');
  });

  it('assetMime theo type, thiếu type thì theo đuôi', () => {
    expect(assetMime(new Blob(['x'], { type: 'image/webp' }))).toBe('image/webp');
    expect(assetMime(new Blob(['x']), 'a.JPG')).toBe('image/jpeg');
    expect(assetMime(new Blob(['x'], { type: 'image/svg+xml' }), 'a.svg')).toBeNull();
  });

  it('assetsUsableBy: ảnh dùng chung + ảnh của chính bài, không mượn ảnh riêng của bài khác', () => {
    const list = [
      assetRow({ id: 's', item_id: null }),
      assetRow({ id: 'mine', item_id: ITEM }),
      assetRow({ id: 'other', item_id: 'khac' }),
    ];
    expect(assetsUsableBy(list, ITEM)?.map((a) => a.id)).toEqual(['s', 'mine']);
    expect(assetsUsableBy(list, null)?.map((a) => a.id)).toEqual(['s']);
    expect(assetsUsableBy(undefined, ITEM)).toBeUndefined();
  });

  it('findAssetBySha256', () => {
    const list = [assetRow({ id: 'x', sha256: 'abc' })];
    expect(findAssetBySha256(list, 'abc')?.id).toBe('x');
    expect(findAssetBySha256(list, null)).toBeUndefined();
  });
});

describe('listSpaceAssets / renameAsset', () => {
  it('đọc bảng assets theo không gian, sắp theo tên', async () => {
    const f = setup({ from: () => ({ data: [assetRow()] }) });
    const list = await listSpaceAssets(SPACE);
    expect(list).toHaveLength(1);
    expect(f.queries[0]).toEqual({
      table: 'assets',
      ops: [
        ['select', '*'],
        ['eq', 'space_id', SPACE],
        ['order', 'name'],
      ],
    });
  });

  it('rename_asset trả { id, name, old_name }; trùng tên → asset_name_taken', async () => {
    setup({ rpc: () => ({ data: { id: 'a1', name: 'moi.png', old_name: 'hinh.png' } }) });
    expect(await renameAsset('a1', 'moi.png')).toEqual({
      id: 'a1',
      name: 'moi.png',
      old_name: 'hinh.png',
    });
    setup({ rpc: () => ({ error: { code: 'P0001', message: 'asset_name_taken' } }) });
    const err = await renameAsset('a1', 'x.png').catch((e: unknown) => e);
    expect(errorKey(err)).toBe('error.assetNameTaken');
  });
});

describe('uploadAsset', () => {
  it('đường dẫn đúng dạng, upload đúng type, register_asset kèm sha256', async () => {
    const f = setup({
      rpc: (_fn, args) => ({
        data: assetRow({
          name: (args.p_asset as { name: string }).name,
          storage_path: (args.p_asset as { storage_path: string }).storage_path,
          item_id: ITEM,
        }),
      }),
    });
    const file = new File(['abc'], 'Sơ đồ.png', { type: 'image/png' });
    const asset = await uploadAsset({ spaceId: SPACE, itemId: ITEM, file });

    const [area, path, blob] = files.uploadFile.mock.calls[0]! as unknown as [string, string, Blob];
    expect(area).toBe('content');
    expect(path).toMatch(new RegExp(`^${SPACE}/${ITEM}/${UUID}-so-do\\.png$`));
    expect(blob.type).toBe('image/png');
    expect(f.rpcCalls[0]?.fn).toBe('register_asset');
    expect(f.rpcCalls[0]?.args).toEqual({
      p_space_id: SPACE,
      p_asset: {
        name: 'so-do.png',
        storage_path: path,
        mime: 'image/png',
        size_bytes: 3,
        item_id: ITEM,
        width: null,
        height: null,
        // sha256("abc")
        sha256: 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
      },
    });
    expect(asset.name).toBe('so-do.png');
  });

  it('không có itemId → _shared; Blob không type + name → suy type từ tên', async () => {
    setup({ rpc: () => ({ data: assetRow() }) });
    await uploadAsset({
      spaceId: SPACE,
      file: new Blob(['abc']),
      name: 'resized.webp',
      width: 800,
      height: 600,
      sha256: null,
    });
    const [, path, blob] = files.uploadFile.mock.calls[0]! as unknown as [string, string, Blob];
    expect(path).toMatch(new RegExp(`^${SPACE}/_shared/${UUID}-resized\\.webp$`));
    expect(blob.type).toBe('image/webp');
  });

  it('register lỗi → xoá file vừa upload, ném lỗi gốc', async () => {
    setup({ rpc: () => ({ error: { code: 'P0001', message: 'asset_name_taken' } }) });
    const err = await uploadAsset({
      spaceId: SPACE,
      file: new File(['abc'], 'a.png', { type: 'image/png' }),
    }).catch((e: unknown) => e);
    expect(err).toMatchObject({ code: 'asset_name_taken' });
    const [, path] = files.uploadFile.mock.calls[0]! as unknown as [string, string];
    expect(files.deleteFilesQuietly).toHaveBeenCalledWith('content', [path]);
  });

  it('mất mạng sau register_asset: đã có dòng theo đường dẫn → trả dòng đó, không xoá', async () => {
    let path = '';
    const f = setup({
      rpc: (_fn, args) => {
        path = (args.p_asset as { storage_path: string }).storage_path;
        return { error: { message: 'TypeError: Failed to fetch' } };
      },
      from: () => ({ data: assetRow({ storage_path: path, name: 'a.png' }) }),
    });
    const asset = await uploadAsset({
      spaceId: SPACE,
      file: new File(['abc'], 'a.png', { type: 'image/png' }),
    });
    expect(asset.storage_path).toBe(path);
    expect(f.queries[0]?.ops).toEqual([
      ['select', '*'],
      ['eq', 'storage_path', path],
      ['maybeSingle'],
    ]);
    expect(files.deleteFilesQuietly).not.toHaveBeenCalled();
  });

  it('mất mạng: chưa có dòng → xoá file; đọc lại cũng lỗi → giữ file', async () => {
    setup({
      rpc: () => ({ error: { message: 'TypeError: Failed to fetch' } }),
      from: () => ({ data: null }),
    });
    const file = new File(['abc'], 'a.png', { type: 'image/png' });
    await expect(uploadAsset({ spaceId: SPACE, file })).rejects.toMatchObject({ code: 'network' });
    expect(files.deleteFilesQuietly).toHaveBeenCalledTimes(1);

    files.deleteFilesQuietly.mockClear();
    setup({
      rpc: () => ({ error: { message: 'TypeError: Failed to fetch' } }),
      from: () => ({ error: { message: 'TypeError: Failed to fetch' } }),
    });
    await expect(uploadAsset({ spaceId: SPACE, file })).rejects.toMatchObject({ code: 'network' });
    expect(files.deleteFilesQuietly).not.toHaveBeenCalled();
  });

  it('kiểm ở client trước khi upload: loại, cỡ, tên', async () => {
    setup({});
    await expect(
      uploadAsset({ spaceId: SPACE, file: new File(['x'], 'a.svg', { type: 'image/svg+xml' }) }),
    ).rejects.toMatchObject({ code: 'unsupported_type' });
    const big = new File([new Uint8Array(10 * 1024 * 1024 + 1)], 'a.png', { type: 'image/png' });
    await expect(uploadAsset({ spaceId: SPACE, file: big })).rejects.toMatchObject({
      code: 'too_large',
    });
    const err = await uploadAsset({
      spaceId: SPACE,
      file: new File(['x'], 'a.png', { type: 'image/png' }),
      name: 'Tên Sai.png',
    }).catch((e: unknown) => e);
    expect(errorKey(err)).toBe('error.invalidAsset.name');
    expect(files.uploadFile).not.toHaveBeenCalled();
  });
});

describe('deleteAssets', () => {
  it('xoá DB rồi dọn R2 theo đường dẫn trả về', async () => {
    const f = setup({ rpc: () => ({ data: ['p/1', 'p/2'] }) });
    expect(await deleteAssets(['a', 'b', 'a'])).toEqual({ paths: ['p/1', 'p/2'], cleaned: true });
    expect(f.rpcCalls).toEqual([{ fn: 'delete_assets', args: { p_ids: ['a', 'b'] } }]);
    expect(files.deleteFilesQuietly).toHaveBeenCalledWith('content', ['p/1', 'p/2']);
  });

  it('chia lô 200 id; dọn R2 lỗi → cleaned false', async () => {
    const f = setup({
      rpc: (_fn, args) => ({ data: (args.p_ids as string[]).map((id) => `p/${id}`) }),
    });
    files.deleteFilesQuietly.mockResolvedValueOnce(false);
    const ids = Array.from({ length: 450 }, (_, i) => `id${i}`);
    const r = await deleteAssets(ids);
    expect(f.rpcCalls.map((c) => (c.args.p_ids as string[]).length)).toEqual([200, 200, 50]);
    expect(r.paths).toHaveLength(450);
    expect(r.cleaned).toBe(false);
  });
});
