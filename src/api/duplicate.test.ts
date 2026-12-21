import { beforeEach, describe, expect, it, vi } from 'vitest';
import { copySlug, duplicateItem, duplicateSpace, isDuplicateDisabled } from './duplicate';
import { ApiError } from './errors';
import { COPY_BATCH, copyBatches, copyFiles, type FileCopyPair } from './files';
import { createFakeDb, type FakeHandlers } from './testing';

const fake = vi.hoisted(() => ({ client: null as unknown }));
vi.mock('./client', () => ({ db: () => fake.client }));

type Invoke = (name: string, body: Record<string, unknown>) => Promise<unknown>;
const fns = vi.hoisted(() => ({ invokeFunction: vi.fn<Invoke>() }));
vi.mock('./functions', () => fns);

function setup(handlers: FakeHandlers) {
  const f = createFakeDb(handlers);
  fake.client = f.client;
  return f;
}

/** Edge Function giả: chép được mọi cặp trừ cặp có `to` trong `bad`. */
function okExcept(bad: string[] = []) {
  fns.invokeFunction.mockImplementation(async (_name, body) => ({
    results: (body.pairs as { from: string; to: string }[]).map((p) =>
      bad.includes(p.to) ? { ...p, ok: false, error: 'source_missing' } : { ...p, ok: true },
    ),
  }));
}

const pair = (i: number, area: FileCopyPair['area'] = 'content'): FileCopyPair => ({
  from: `s/i/${i}-a.png`,
  to: `n/j/${i}-a.png`,
  area,
});

beforeEach(() => {
  fns.invokeFunction.mockReset();
});

describe('duplicateItem / duplicateSpace', () => {
  it('gửi đúng tham số RPC và kiểm kết quả bằng zod', async () => {
    const f = setup({
      rpc: (fn) =>
        fn === 'duplicate_item'
          ? {
              data: {
                item_id: 'new',
                space_id: 'sp2',
                slug: 'q-ban-sao',
                file_copies: [{ from: 'a/b/c', to: 'd/e/f', area: 'content' }],
              },
            }
          : { data: { space_id: 'sp9', slug: 'x-ban-sao', item_count: 3, file_copies: [] } },
    });
    const r = await duplicateItem({
      itemId: 'i1',
      targetSpaceId: 'sp2',
      slug: 'q-ban-sao',
      title: 'Quiz (bản sao)',
    });
    expect(r.item_id).toBe('new');
    expect(r.file_copies).toHaveLength(1);
    const s = await duplicateSpace({ spaceId: 'sp1', slug: 'x-ban-sao', title: 'X' });
    expect(s).toMatchObject({ space_id: 'sp9', item_count: 3 });
    expect(f.rpcCalls).toEqual([
      {
        fn: 'duplicate_item',
        args: {
          p_item_id: 'i1',
          p_target_space_id: 'sp2',
          p_slug: 'q-ban-sao',
          p_title: 'Quiz (bản sao)',
        },
      },
      { fn: 'duplicate_space', args: { p_space_id: 'sp1', p_slug: 'x-ban-sao', p_title: 'X' } },
    ]);
  });

  it('lỗi server giữ mã và detail (asset_name_conflict liệt kê tên)', async () => {
    setup({
      rpc: () => ({
        error: { code: 'P0001', message: 'asset_name_conflict', details: 'a.png,b.png' },
      }),
    });
    const err = await duplicateItem({ itemId: 'i', targetSpaceId: 's', slug: 'x', title: 'X' })
      .then(() => null)
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ code: 'asset_name_conflict', detail: 'a.png,b.png' });
  });

  it('kết quả sai dạng: invalid_input', async () => {
    setup({ rpc: () => ({ data: { item_id: 1 } }) });
    await expect(
      duplicateItem({ itemId: 'i', targetSpaceId: 's', slug: 'x', title: 'X' }),
    ).rejects.toMatchObject({ code: 'invalid_input' });
  });
});

describe('copySlug', () => {
  it('thêm -ban-sao và cắt cho vừa giới hạn', () => {
    expect(copySlug('de-thi', 80)).toBe('de-thi-ban-sao');
    const long = copySlug('a'.repeat(58) + '-b', 60);
    expect(long.length).toBeLessThanOrEqual(60);
    expect(long.endsWith('-ban-sao')).toBe(true);
    expect(long).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });
});

describe('copyBatches', () => {
  it('tách theo khu, tối đa 200 cặp mỗi lô', () => {
    const pairs = [...Array.from({ length: 450 }, (_, i) => pair(i)), pair(999, 'public')];
    const batches = copyBatches(pairs);
    expect(batches.map((b) => b.length)).toEqual([COPY_BATCH, COPY_BATCH, 50, 1]);
    expect(batches[3]![0]!.area).toBe('public');
  });

  it('đường dẫn dài: lô nhỏ hơn để thân request dưới 64 KB', () => {
    const long = (i: number): FileCopyPair => ({
      from: `${'x'.repeat(200)}/${i}`,
      to: `${'y'.repeat(200)}/${i}`,
      area: 'content',
    });
    const batches = copyBatches(Array.from({ length: 200 }, (_, i) => long(i)));
    expect(batches.length).toBeGreaterThan(1);
    for (const b of batches) expect(JSON.stringify(b).length).toBeLessThan(60_000);
  });
});

describe('copyFiles', () => {
  it('chép hết: không còn cặp lỗi, báo tiến độ sau mỗi lô', async () => {
    okExcept();
    const progress: [number, number][] = [];
    const failed = await copyFiles(
      Array.from({ length: 250 }, (_, i) => pair(i)),
      (d, t) => progress.push([d, t]),
    );
    expect(failed).toEqual([]);
    expect(progress).toEqual([
      [0, 250],
      [200, 250],
      [250, 250],
    ]);
    expect(fns.invokeFunction).toHaveBeenCalledTimes(2);
    expect(fns.invokeFunction.mock.calls[0]![1]).toMatchObject({ action: 'copy', area: 'content' });
    expect((fns.invokeFunction.mock.calls[0]![1].pairs as unknown[])[0]).toEqual({
      from: 's/i/0-a.png',
      to: 'n/j/0-a.png',
    });
  });

  it('lỗi một phần: trả đúng các cặp lỗi kèm mã', async () => {
    okExcept(['n/j/1-a.png']);
    const failed = await copyFiles([pair(0), pair(1), pair(2, 'public')]);
    expect(failed).toEqual([{ ...pair(1), error: 'source_missing' }]);
  });

  it('cả lô lỗi (mất mạng): mọi cặp của lô vào danh sách lỗi, lô khác vẫn chạy', async () => {
    fns.invokeFunction.mockImplementation(async (_name, body) => {
      if (body.area === 'content') throw new ApiError('network');
      return {
        results: (body.pairs as { from: string; to: string }[]).map((p) => ({ ...p, ok: true })),
      };
    });
    const failed = await copyFiles([pair(0), pair(1), pair(2, 'public')]);
    expect(failed).toEqual([
      { ...pair(0), error: 'network' },
      { ...pair(1), error: 'network' },
    ]);
  });
});

describe('isDuplicateDisabled (025_fork_toggle)', () => {
  it('chỉ nhận forbidden kèm detail duplicate_disabled', () => {
    expect(
      isDuplicateDisabled(new ApiError('forbidden', undefined, { detail: 'duplicate_disabled' })),
    ).toBe(true);
    expect(isDuplicateDisabled(new ApiError('forbidden'))).toBe(false);
    expect(
      isDuplicateDisabled(new ApiError('not_found', undefined, { detail: 'duplicate_disabled' })),
    ).toBe(false);
    expect(isDuplicateDisabled(new Error('duplicate_disabled'))).toBe(false);
  });
});
