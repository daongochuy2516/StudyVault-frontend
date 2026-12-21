import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ANNOTATION_LIMITS,
  annotationRowSchema,
  fetchMyAnnotations,
  guestBookmarksKey,
  lessonAnchorSchema,
  myBookmarkSchema,
  pdfAnchorSchema,
  readGuestBookmarks,
  useAddBookmark,
  useDeleteBookmark,
  useDeleteMyAnnotations,
  useItemBookmarks,
  useMyBookmarks,
} from './annotations';
import { ApiError, errorKey } from './errors';
import { queryKeys } from './keys';
import { createFakeDb, type FakeHandlers } from './testing';

const fake = vi.hoisted(() => ({ client: null as unknown }));
vi.mock('./client', () => ({ db: () => fake.client }));

function setup(handlers: FakeHandlers) {
  const f = createFakeDb(handlers);
  fake.client = f.client;
  return f;
}

const ITEM = '33333333-3333-4333-8333-333333333333';

function wrapper() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const Wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return { client, Wrapper };
}

beforeEach(() => {
  localStorage.clear();
  fake.client = null;
});

describe('schema anchor (khớp trigger 014)', () => {
  it('lesson: các khoá cho phép, giới hạn độ dài, không nhận khoá lạ / page', () => {
    expect(
      lessonAnchorSchema.safeParse({
        heading: 'a',
        quote: 'q',
        prefix: 'p',
        suffix: 's',
        offset: 3,
      }).success,
    ).toBe(true);
    expect(lessonAnchorSchema.safeParse({}).success).toBe(true);
    expect(lessonAnchorSchema.safeParse({ offset: 100_000_000 }).success).toBe(true);
    for (const bad of [
      { heading: '' },
      { heading: 'h'.repeat(201) },
      { quote: 'q'.repeat(1001) },
      { prefix: 'p'.repeat(65) },
      { offset: -1 },
      { offset: 1.5 },
      { offset: 100_000_001 },
      { page: 1 },
      { foo: 'x' },
    ]) {
      expect(lessonAnchorSchema.safeParse(bad).success).toBe(false);
    }
  });

  it('pdf: page bắt buộc 1..100000, rects ≤ 50 khung 4 số trong 0..1', () => {
    expect(pdfAnchorSchema.safeParse({ page: 1, rects: [[0, 0, 1, 1]], quote: 'x' }).success).toBe(
      true,
    );
    for (const bad of [
      {},
      { page: 0 },
      { page: 100_001 },
      { page: 2.5 },
      { page: 1, rects: [[0, 0, 1]] },
      { page: 1, rects: [[0, 0, 1.1, 1]] },
      { page: 1, rects: Array.from({ length: 51 }, () => [0, 0, 1, 1]) },
      { page: 1, heading: 'x' },
    ]) {
      expect(pdfAnchorSchema.safeParse(bad).success).toBe(false);
    }
  });
});

describe('dấu trang của khách (localStorage)', () => {
  it('readGuestBookmarks bỏ dòng hỏng, anchor sai loại, JSON hỏng', () => {
    localStorage.setItem(
      guestBookmarksKey(ITEM),
      JSON.stringify([
        { id: 'a', anchor: { page: 2 }, label: 'Trang 2', createdAt: '2026-12-01' },
        { id: 'b', anchor: { heading: 'x' }, label: null, createdAt: '2026-12-02' },
        { id: 'c', anchor: { page: 0 }, label: null, createdAt: '2026-12-03' },
        { nope: true },
        'chuỗi',
      ]),
    );
    expect(readGuestBookmarks(ITEM, 'pdf').map((b) => b.id)).toEqual(['a']);
    expect(readGuestBookmarks(ITEM, 'lesson').map((b) => b.id)).toEqual(['b']);
    localStorage.setItem(guestBookmarksKey(ITEM), '{hỏng');
    expect(readGuestBookmarks(ITEM, 'pdf')).toEqual([]);
    localStorage.setItem(guestBookmarksKey(ITEM), '{"a":1}');
    expect(readGuestBookmarks(ITEM, 'pdf')).toEqual([]);
  });

  it('thêm / xoá qua hook, không gọi server; nhãn cắt 120 ký tự; khoá xoá khi rỗng', async () => {
    const { Wrapper } = wrapper();
    const { result } = renderHook(
      () => ({
        list: useItemBookmarks(ITEM, 'pdf', 'guest'),
        add: useAddBookmark(ITEM, 'pdf', 'guest'),
        remove: useDeleteBookmark(ITEM, 'pdf', 'guest'),
      }),
      { wrapper: Wrapper },
    );
    await waitFor(() => expect(result.current.list.data).toEqual([]));
    await act(() =>
      result.current.add.mutateAsync({ anchor: { page: 4 }, label: 'x'.repeat(200) }),
    );
    await waitFor(() => expect(result.current.list.data).toHaveLength(1));
    const created = result.current.list.data![0]!;
    expect(created).toMatchObject({ itemId: ITEM, anchor: { page: 4 } });
    expect(created.label).toHaveLength(ANNOTATION_LIMITS.label);
    expect(JSON.parse(localStorage.getItem(guestBookmarksKey(ITEM))!)).toHaveLength(1);
    await act(() => result.current.remove.mutateAsync(created.id));
    await waitFor(() => expect(result.current.list.data).toEqual([]));
    expect(localStorage.getItem(guestBookmarksKey(ITEM))).toBeNull();
    expect(fake.client).toBeNull();
  });

  it('anchor sai thì từ chối trước khi lưu (invalid_annotation:anchor)', async () => {
    const { Wrapper } = wrapper();
    const { result } = renderHook(() => useAddBookmark(ITEM, 'pdf', 'guest'), { wrapper: Wrapper });
    await expect(
      result.current.mutateAsync({ anchor: { page: 0 } as never }),
    ).rejects.toMatchObject({ code: 'invalid_annotation', detail: 'anchor' });
    expect(localStorage.getItem(guestBookmarksKey(ITEM))).toBeNull();
  });

  it('quá giới hạn dấu trang của khách: annotation_limit', async () => {
    localStorage.setItem(
      guestBookmarksKey(ITEM),
      JSON.stringify(
        Array.from({ length: ANNOTATION_LIMITS.guestBookmarks }, (_, i) => ({
          id: `g${i}`,
          anchor: { page: 1 },
          label: null,
          createdAt: '2026-12-01',
        })),
      ),
    );
    const { Wrapper } = wrapper();
    const { result } = renderHook(() => useAddBookmark(ITEM, 'pdf', 'guest'), { wrapper: Wrapper });
    await expect(result.current.mutateAsync({ anchor: { page: 2 } })).rejects.toMatchObject({
      code: 'annotation_limit',
    });
  });

  it('localStorage hỏng (chế độ riêng tư): storage_unavailable', async () => {
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });
    const { Wrapper } = wrapper();
    const { result } = renderHook(() => useAddBookmark(ITEM, 'lesson', 'guest'), {
      wrapper: Wrapper,
    });
    await expect(result.current.mutateAsync({ anchor: {} })).rejects.toMatchObject({
      code: 'storage_unavailable',
    });
    spy.mockRestore();
  });
});

describe('dấu trang của tài khoản (bảng annotations)', () => {
  const fullRow = (over: Record<string, unknown>) => ({
    item_id: ITEM,
    kind: 'bookmark',
    color: null,
    label: null,
    note_md: null,
    ink: null,
    created_at: '2026-12-01',
    updated_at: '2026-12-01',
    ...over,
  });

  it('đọc qua RPC my_annotations (không select thẳng bảng), bỏ dòng anchor sai', async () => {
    const f = setup({
      rpc: () => ({
        data: [
          fullRow({ id: 'r1', anchor: { heading: 'a' }, label: 'A' }),
          fullRow({ id: 'r2', anchor: { page: 3 }, created_at: '2026-12-02' }),
        ],
      }),
    });
    const { Wrapper } = wrapper();
    const { result } = renderHook(() => useItemBookmarks(ITEM, 'lesson', 'account'), {
      wrapper: Wrapper,
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual([
      { id: 'r1', itemId: ITEM, anchor: { heading: 'a' }, label: 'A', createdAt: '2026-12-01' },
    ]);
    expect(f.rpcCalls).toEqual([
      { fn: 'my_annotations', args: { p_item_id: ITEM, p_kinds: ['bookmark'] } },
    ]);
    // Policy select gọi can_view_item mỗi dòng (chậm): trình đọc không đọc thẳng bảng.
    expect(f.queries).toEqual([]);
  });

  it('fetchMyAnnotations: mọi mục / lọc loại; kinds rỗng là lỗi, không gọi server', async () => {
    const f = setup({
      rpc: () => ({
        data: [fullRow({ id: 'h1', kind: 'highlight', color: 'yellow', anchor: {} })],
      }),
    });
    await expect(fetchMyAnnotations(null)).resolves.toEqual([
      fullRow({ id: 'h1', kind: 'highlight', color: 'yellow', anchor: {} }),
    ]);
    await expect(fetchMyAnnotations(null, [])).rejects.toMatchObject({
      code: 'invalid_input',
      detail: 'kinds',
    });
    expect(f.rpcCalls).toEqual([
      { fn: 'my_annotations', args: { p_item_id: null, p_kinds: null } },
    ]);
    expect(
      annotationRowSchema.safeParse(fullRow({ id: 'x', anchor: {}, kind: 'comment' })).success,
    ).toBe(false);
  });

  it('thêm: insert (không gửi user_id), cập nhật cache, làm mới my_bookmarks', async () => {
    const f = setup({
      from: (q) =>
        q.ops.some(([op]) => op === 'insert')
          ? {
              data: {
                id: 'n1',
                item_id: ITEM,
                anchor: { page: 9 },
                label: 'Trang 9',
                created_at: '2026-12-21',
              },
            }
          : { data: [] },
    });
    const { client, Wrapper } = wrapper();
    client.setQueryData(queryKeys.annotations.mine, []);
    const { result } = renderHook(
      () => ({
        list: useItemBookmarks(ITEM, 'pdf', 'account'),
        add: useAddBookmark(ITEM, 'pdf', 'account'),
      }),
      { wrapper: Wrapper },
    );
    await waitFor(() => expect(result.current.list.isSuccess).toBe(true));
    await act(() => result.current.add.mutateAsync({ anchor: { page: 9 }, label: ' Trang 9 ' }));
    const insert = f.queries.find((q) => q.ops.some(([op]) => op === 'insert'))!;
    expect(insert.ops.find(([op]) => op === 'insert')![1]).toEqual({
      item_id: ITEM,
      kind: 'bookmark',
      anchor: { page: 9 },
      label: 'Trang 9',
    });
    await waitFor(() => expect(result.current.list.data?.map((b) => b.id)).toEqual(['n1']));
    expect(client.getQueryState(queryKeys.annotations.mine)?.isInvalidated).toBe(true);
  });

  it('lỗi từ trigger được chuẩn hoá (annotation_limit, item_type_mismatch:annotation)', async () => {
    setup({ from: () => ({ error: { code: 'P0001', message: 'annotation_limit' } }) });
    const { Wrapper } = wrapper();
    const { result } = renderHook(() => useAddBookmark(ITEM, 'lesson', 'account'), {
      wrapper: Wrapper,
    });
    await expect(result.current.mutateAsync({ anchor: {} })).rejects.toBeInstanceOf(ApiError);
    expect(errorKey(new ApiError('annotation_limit'))).toBe('error.annotationLimit');
    expect(errorKey(new ApiError('item_type_mismatch', 400, { detail: 'annotation' }))).toBe(
      'error.annotationItemType',
    );
    expect(errorKey(new ApiError('invalid_annotation'))).toBe('error.invalidAnnotation');
    expect(errorKey(new ApiError('storage_unavailable'))).toBe('error.storageUnavailable');
  });

  it('xoá: delete theo id', async () => {
    const f = setup({ from: () => ({ data: [] }) });
    const { Wrapper } = wrapper();
    const { result } = renderHook(() => useDeleteBookmark(ITEM, 'lesson', 'account'), {
      wrapper: Wrapper,
    });
    await act(() => result.current.mutateAsync('r1'));
    const ops = f.queries[0]!.ops;
    expect(ops[0]?.[0]).toBe('delete');
    expect(ops).toContainEqual(['eq', 'id', 'r1']);
  });

  it('mode off: không đọc gì, ghi thì forbidden', async () => {
    const { Wrapper } = wrapper();
    const { result } = renderHook(
      () => ({
        list: useItemBookmarks(ITEM, 'lesson', 'off'),
        add: useAddBookmark(ITEM, 'lesson', 'off'),
      }),
      { wrapper: Wrapper },
    );
    expect(result.current.list.fetchStatus).toBe('idle');
    await expect(result.current.add.mutateAsync({ anchor: {} })).rejects.toMatchObject({
      code: 'forbidden',
    });
  });
});

describe('RPC', () => {
  const row = {
    id: 'b1',
    item_id: ITEM,
    title: 'Bài',
    type: 'lesson',
    space_id: 's1',
    space_slug: 'kg',
    space_title: 'Không gian',
    item_slug: 'bai',
    anchor: { heading: 'a' },
    label: null,
    created_at: '2026-12-21',
  };

  it('my_bookmarks: parse zod; dữ liệu lạ thì lỗi', async () => {
    const f = setup({ rpc: () => ({ data: [row] }) });
    const { Wrapper } = wrapper();
    const { result } = renderHook(() => useMyBookmarks(), { wrapper: Wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data).toEqual([row]);
    expect(f.rpcCalls).toEqual([{ fn: 'my_bookmarks', args: {} }]);
    expect(myBookmarkSchema.safeParse({ ...row, type: 'quiz' }).success).toBe(false);
  });

  it('delete_my_annotations: tham số mặc định null, lọc loại, invalidate annotations', async () => {
    const f = setup({ rpc: () => ({ data: 3 }) });
    const { client, Wrapper } = wrapper();
    client.setQueryData(queryKeys.annotations.bookmarks(ITEM, 'account'), []);
    const { result } = renderHook(() => useDeleteMyAnnotations(), { wrapper: Wrapper });
    await expect(result.current.mutateAsync({})).resolves.toBe(3);
    await act(() => result.current.mutateAsync({ itemId: ITEM, kinds: ['highlight', 'note'] }));
    expect(f.rpcCalls).toEqual([
      { fn: 'delete_my_annotations', args: { p_item_id: null, p_kinds: null } },
      { fn: 'delete_my_annotations', args: { p_item_id: ITEM, p_kinds: ['highlight', 'note'] } },
    ]);
    expect(
      client.getQueryState(queryKeys.annotations.bookmarks(ITEM, 'account'))?.isInvalidated,
    ).toBe(true);
  });

  it('delete_my_annotations: kinds rỗng là invalid_input, KHÔNG thành "xoá mọi loại"', async () => {
    const f = setup({ rpc: () => ({ data: 99 }) });
    const { Wrapper } = wrapper();
    const { result } = renderHook(() => useDeleteMyAnnotations(), { wrapper: Wrapper });
    await expect(result.current.mutateAsync({ itemId: ITEM, kinds: [] })).rejects.toMatchObject({
      code: 'invalid_input',
      detail: 'kinds',
    });
    await expect(result.current.mutateAsync({ kinds: [] })).rejects.toMatchObject({
      code: 'invalid_input',
    });
    expect(f.rpcCalls).toEqual([]);
  });
});
