import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, errorKey, errorMessage, fromPostgrest } from './errors';
import { createFakeDb, type FakeHandlers } from './testing';
import {
  claimStorageGc,
  drainStorageGc,
  listTrash,
  purgeItem,
  restoreItem,
  restoreSlugArg,
  restoreSpace,
  trashItem,
  trashSpace,
} from './trash';

const fake = vi.hoisted(() => ({ client: null as unknown }));
vi.mock('./client', () => ({ db: () => fake.client }));

type InvokeBody = { action: string; area: string; paths: string[] };
type Invoke = (name: string, body: Record<string, unknown>) => Promise<unknown>;
const fns = vi.hoisted(() => ({
  // Mặc định: Edge Function `files` xoá được hết.
  invokeFunction: vi.fn<Invoke>(async (_name, body) => ({
    deleted: (body.paths as string[]).length,
  })),
}));
vi.mock('./functions', () => fns);

/** Các lời gọi `files` action `delete`: [khu, đường dẫn]. */
function deleteCalls() {
  return fns.invokeFunction.mock.calls.map(([, b]) => {
    const body = b as InvokeBody;
    return [body.area, body.paths];
  });
}

function setup(handlers: FakeHandlers) {
  const f = createFakeDb(handlers);
  fake.client = f.client;
  return f;
}

beforeEach(() => {
  fns.invokeFunction.mockReset();
  fns.invokeFunction.mockImplementation(async (_name, body) => ({
    deleted: (body.paths as string[]).length,
  }));
});

const ITEM = {
  id: 'i1',
  slug: 'qa',
  title: 'Quiz A',
  type: 'quiz',
  status: 'published',
  space_id: 's1',
  space_slug: 'tr-a',
  space_title: 'Không gian A',
  deleted_at: '2026-12-21T08:00:00.123+00:00',
  deleted_by: 'u1',
  deleted_by_name: 'Huy',
  purge_at: '2027-01-20T08:00:00.123+00:00',
  question_count: 12,
};

const SPACE = {
  id: 's9',
  slug: 'tr-c',
  title: 'Không gian C',
  visibility: 'public',
  status: 'published',
  deleted_at: '2026-12-21T08:00:00+00:00',
  deleted_by: null,
  deleted_by_name: null,
  purge_at: '2027-01-20T08:00:00+00:00',
  item_count: 3,
};

describe('list_trash', () => {
  it('kiểm bằng zod và trả nguyên dữ liệu', async () => {
    const f = setup({ rpc: () => ({ data: { spaces: [SPACE], items: [ITEM] } }) });
    expect(await listTrash()).toEqual({ spaces: [SPACE], items: [ITEM] });
    expect(f.rpcCalls).toEqual([{ fn: 'list_trash', args: {} }]);
  });

  it('dữ liệu sai hình dạng → invalid_input', async () => {
    setup({ rpc: () => ({ data: { spaces: [{ id: 1 }], items: [] } }) });
    await expect(listTrash()).rejects.toMatchObject({ code: 'invalid_input' });
  });
});

describe('chuyển vào / khôi phục / xoá vĩnh viễn', () => {
  it('trash_item / trash_space gửi đúng tham số, trả purge_at', async () => {
    const f = setup({ rpc: () => ({ data: '2027-01-20T00:00:00+00:00' }) });
    expect(await trashItem('i1')).toBe('2027-01-20T00:00:00+00:00');
    expect(await trashSpace('s1')).toBe('2027-01-20T00:00:00+00:00');
    expect(f.rpcCalls).toEqual([
      { fn: 'trash_item', args: { p_item_id: 'i1' } },
      { fn: 'trash_space', args: { p_space_id: 's1' } },
    ]);
  });

  it('restoreSlugArg: rỗng / trùng slug cũ = null, còn lại chuẩn hoá chữ thường', () => {
    expect(restoreSlugArg(undefined)).toBeNull();
    expect(restoreSlugArg('   ')).toBeNull();
    expect(restoreSlugArg(' QA-Moi ')).toBe('qa-moi');
    expect(restoreSlugArg('qa', 'qa')).toBeNull();
  });

  it('restore_item / restore_space: p_new_slug null khi không đổi', async () => {
    const f = setup({
      rpc: (fn) => ({
        data:
          fn === 'restore_item'
            ? { id: 'i1', slug: 'qa', space_id: 's1' }
            : { id: 's1', slug: 'x' },
      }),
    });
    expect(await restoreItem('i1')).toEqual({ id: 'i1', slug: 'qa', space_id: 's1' });
    expect(await restoreSpace('s1', 'X')).toEqual({ id: 's1', slug: 'x' });
    expect(f.rpcCalls).toEqual([
      { fn: 'restore_item', args: { p_item_id: 'i1', p_new_slug: null } },
      { fn: 'restore_space', args: { p_space_id: 's1', p_new_slug: 'x' } },
    ]);
  });

  it('lỗi của server giữ mã + detail (space_in_trash, slug_taken:in_trash)', async () => {
    setup({ rpc: () => ({ error: { code: 'P0001', message: 'space_in_trash' } }) });
    await expect(restoreItem('i1')).rejects.toMatchObject({ code: 'space_in_trash' });
    setup({
      rpc: () => ({ error: { code: 'P0001', message: 'slug_taken', details: 'in_trash' } }),
    });
    const err = await restoreItem('i1', 'qb').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(errorKey(err)).toBe('trash.error.slugInTrash');
  });

  it('purge_item trả mảng đường dẫn', async () => {
    const f = setup({ rpc: () => ({ data: ['s/i/a.pdf', 's/i/b.png'] }) });
    expect(await purgeItem('i1')).toEqual(['s/i/a.pdf', 's/i/b.png']);
    expect(f.rpcCalls[0]).toEqual({ fn: 'purge_item', args: { p_item_id: 'i1' } });
  });
});

describe('thông báo lỗi', () => {
  it('in_trash, space_in_trash, not_in_trash, slug_taken (thường và trong thùng rác)', () => {
    expect(errorMessage(fromPostgrest({ code: 'P0001', message: 'in_trash' }))).toBe(
      'Nội dung này đang nằm trong thùng rác. Khôi phục trước khi sửa.',
    );
    expect(errorKey(new ApiError('space_in_trash'))).toBe('trash.error.spaceInTrash');
    expect(errorKey(new ApiError('not_in_trash'))).toBe('trash.error.notInTrash');
    expect(errorKey(new ApiError('slug_taken'))).toBe('error.slugTaken');
    expect(
      errorKey(fromPostgrest({ code: 'P0001', message: 'slug_taken', details: 'in_trash' })),
    ).toBe('trash.error.slugInTrash');
  });
});

describe('hàng đợi dọn R2', () => {
  it('claim: id bigint (số hoặc chuỗi) → number', async () => {
    setup({
      rpc: () => ({
        data: [
          { id: 1, area: 'content', path: 'a/b/c.pdf' },
          { id: '2', area: 'public', path: 'covers/s/x.webp' },
        ],
      }),
    });
    expect(await claimStorageGc(10)).toEqual([
      { id: 1, area: 'content', path: 'a/b/c.pdf' },
      { id: 2, area: 'public', path: 'covers/s/x.webp' },
    ]);
  });

  it('drain: xoá theo khu, chỉ xác nhận phần xoá được, dừng khi lô cuối nhỏ hơn batch', async () => {
    const batches = [
      [
        { id: 1, area: 'content', path: 's/i/a.pdf' },
        { id: 2, area: 'public', path: 'covers/s/x.webp' },
        { id: 3, area: 'content', path: 's/i/b.png' },
      ],
    ];
    const f = setup({
      rpc: (fn, args) => {
        if (fn === 'claim_storage_gc') return { data: batches.shift() ?? [] };
        if (fn === 'ack_storage_gc') return { data: (args.p_ids as number[]).length };
        return {};
      },
    });
    fns.invokeFunction.mockImplementation(async (_name, body) => {
      if (body.area === 'public') throw new ApiError('forbidden', 403);
      return { deleted: (body.paths as string[]).length };
    });
    expect(await drainStorageGc({ batch: 100 })).toEqual({ deleted: 2, failed: 1 });
    expect(fns.invokeFunction).toHaveBeenCalledWith('files', {
      action: 'delete',
      area: 'content',
      paths: ['s/i/a.pdf', 's/i/b.png'],
    });
    // Lô một đường dẫn bị từ chối: không thử lại từng cái.
    expect(deleteCalls()).toEqual([
      ['content', ['s/i/a.pdf', 's/i/b.png']],
      ['public', ['covers/s/x.webp']],
    ]);
    expect(f.rpcCalls.map((c) => c.fn)).toEqual(['claim_storage_gc', 'ack_storage_gc']);
    expect(f.rpcCalls[1]?.args).toEqual({ p_ids: [1, 3] });
  });

  it('drain: lô đầy thì nhận tiếp, hàng đợi trống thì dừng; không có gì thì không ack', async () => {
    const batches = [
      [
        { id: 1, area: 'content', path: 'a/b/1' },
        { id: 2, area: 'content', path: 'a/b/2' },
      ],
      [],
    ];
    const f = setup({
      rpc: (fn) => (fn === 'claim_storage_gc' ? { data: batches.shift() ?? [] } : { data: 2 }),
    });
    expect(await drainStorageGc({ batch: 2 })).toEqual({ deleted: 2, failed: 0 });
    expect(f.rpcCalls.map((c) => c.fn)).toEqual([
      'claim_storage_gc',
      'ack_storage_gc',
      'claim_storage_gc',
    ]);
  });
  it('drain: 403 cả lô vì một đường dẫn hỏng → thử từng đường dẫn, xác nhận phần xoá được', async () => {
    const f = setup({
      rpc: (fn, args) => {
        if (fn === 'claim_storage_gc')
          return {
            data: [
              { id: 1, area: 'content', path: 's/i/a.pdf' },
              { id: 2, area: 'content', path: 'cu/i/hong.pdf' },
              { id: 3, area: 'content', path: 's/i/b.png' },
            ],
          };
        if (fn === 'ack_storage_gc') return { data: (args.p_ids as number[]).length };
        return {};
      },
    });
    fns.invokeFunction.mockImplementation(async (_name, body) => {
      if ((body.paths as string[]).includes('cu/i/hong.pdf')) throw new ApiError('forbidden', 403);
      return { deleted: (body.paths as string[]).length };
    });
    expect(await drainStorageGc({ batch: 100 })).toEqual({ deleted: 2, failed: 1 });
    expect(deleteCalls()).toEqual([
      ['content', ['s/i/a.pdf', 'cu/i/hong.pdf', 's/i/b.png']],
      ['content', ['s/i/a.pdf']],
      ['content', ['cu/i/hong.pdf']],
      ['content', ['s/i/b.png']],
    ]);
    expect(f.rpcCalls.find((c) => c.fn === 'ack_storage_gc')?.args).toEqual({ p_ids: [1, 3] });
  });

  it('drain: 200 nhưng deleted < số đường dẫn (R2 lỗi một phần) → chỉ xác nhận đường dẫn xoá được', async () => {
    const f = setup({
      rpc: (fn, args) => {
        if (fn === 'claim_storage_gc')
          return {
            data: [
              { id: 1, area: 'content', path: 's/i/a.pdf' },
              { id: 2, area: 'content', path: 's/i/r2-loi.pdf' },
            ],
          };
        if (fn === 'ack_storage_gc') return { data: (args.p_ids as number[]).length };
        return {};
      },
    });
    fns.invokeFunction.mockImplementation(async (_name, body) => {
      const paths = body.paths as string[];
      return { deleted: paths.filter((p) => p !== 's/i/r2-loi.pdf').length };
    });
    expect(await drainStorageGc({ batch: 100 })).toEqual({ deleted: 1, failed: 1 });
    expect(f.rpcCalls.find((c) => c.fn === 'ack_storage_gc')?.args).toEqual({ p_ids: [1] });
  });

  it('drain: lỗi mạng / 5xx → không xác nhận gì, không thử từng đường dẫn', async () => {
    const f = setup({
      rpc: (fn) =>
        fn === 'claim_storage_gc'
          ? {
              data: [
                { id: 1, area: 'content', path: 's/i/a.pdf' },
                { id: 2, area: 'content', path: 's/i/b.pdf' },
              ],
            }
          : { data: 0 },
    });
    fns.invokeFunction.mockImplementation(async () => {
      throw new ApiError('network');
    });
    expect(await drainStorageGc({ batch: 100 })).toEqual({ deleted: 0, failed: 2 });
    expect(fns.invokeFunction).toHaveBeenCalledTimes(1);
    expect(f.rpcCalls.map((c) => c.fn)).toEqual(['claim_storage_gc']);
  });

  it('drain: phản hồi Edge Function sai dạng → coi như chưa xoá', async () => {
    const f = setup({
      rpc: (fn) =>
        fn === 'claim_storage_gc'
          ? { data: [{ id: 1, area: 'public', path: 'covers/s/x.webp' }] }
          : { data: 0 },
    });
    fns.invokeFunction.mockImplementation(async () => ({ ok: true }));
    expect(await drainStorageGc({ batch: 100 })).toEqual({ deleted: 0, failed: 1 });
    expect(f.rpcCalls.map((c) => c.fn)).toEqual(['claim_storage_gc']);
  });
});
