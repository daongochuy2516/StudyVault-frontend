import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ANCHOR_BYTES,
  ANNOTATION_LIMITS,
  GUEST_ANNOTATION_LIMIT,
  anchorTextBytes,
  cleanNote,
  clipText,
  fitAnchor,
  wellFormedText,
  dismissGuestMove,
  groupMyNotes,
  guestAnnotationCount,
  guestAnnotationsKey,
  inkStrokeSchema,
  isGuestMoveDismissed,
  kindFor,
  newAnnotationId,
  parseReaderAnnotation,
  readGuestAnnotations,
  useAddAnnotation,
  useClearItemAnnotations,
  useDeleteAnnotation,
  useItemAnnotations,
  useMoveGuestAnnotations,
  useMyNotes,
  useUpdateAnnotation,
  type AnnotationRow,
  type ReaderAnnotation,
} from '../../../api/annotations';
import { queryKeys } from '../../../api/keys';
import { createFakeDb, type FakeHandlers } from '../../../api/testing';

// Phần W9 của src/api/annotations.ts: schema zod (khớp trigger 014), kho khách localStorage, hook
// thêm / sửa / xoá lạc quan, chuyển ghi chú khách lên tài khoản, gom ghi chú cho /me.

const fake = vi.hoisted(() => ({ client: null as unknown }));
vi.mock('../../../api/client', () => ({ db: () => fake.client }));

function setup(handlers: FakeHandlers) {
  const f = createFakeDb(handlers);
  fake.client = f.client;
  return f;
}

const ITEM = '44444444-4444-4444-8444-444444444444';

function wrapper() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const Wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return { client, Wrapper };
}

function row(p: Partial<AnnotationRow> = {}): AnnotationRow {
  return {
    id: 'r1',
    item_id: ITEM,
    kind: 'highlight',
    anchor: { quote: 'đoạn trích', heading: 'cau-1' },
    color: 'yellow',
    label: null,
    note_md: null,
    ink: null,
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
    ...p,
  };
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  fake.client = null;
});

describe('schema (khớp trigger check_annotation_row của 014)', () => {
  it('tô sáng bài học cần đoạn trích; có ghi chú → kind note; ghi chú rỗng → highlight', () => {
    expect(
      parseReaderAnnotation('lesson', {
        kind: 'highlight',
        anchor: { quote: 'x' },
        color: 'green',
      }),
    ).toEqual({
      kind: 'highlight',
      anchor: { quote: 'x' },
      color: 'green',
      noteMd: null,
      ink: null,
    });
    expect(
      parseReaderAnnotation('lesson', {
        kind: 'highlight',
        anchor: { quote: 'x' },
        noteMd: '  ý  ',
      }),
    ).toMatchObject({ kind: 'note', noteMd: 'ý', color: 'yellow' });
    expect(
      parseReaderAnnotation('lesson', { kind: 'note', anchor: { quote: 'x' }, noteMd: '   ' }).kind,
    ).toBe('highlight');
    expect(() => parseReaderAnnotation('lesson', { kind: 'highlight', anchor: {} })).toThrow(
      expect.objectContaining({ code: 'invalid_annotation', detail: 'anchor' }),
    );
    // Khoá lạ (page trong bài học) → anchor sai, như trigger.
    expect(() =>
      parseReaderAnnotation('lesson', { kind: 'highlight', anchor: { quote: 'x', page: 1 } }),
    ).toThrow(expect.objectContaining({ detail: 'anchor' }));
  });

  it('PDF: tô sáng cần khung; nét vẽ chỉ cho PDF, đúng schema và ≤ 64 KB', () => {
    expect(
      parseReaderAnnotation('pdf', {
        kind: 'highlight',
        anchor: { page: 2, rects: [[0.1, 0.1, 0.2, 0.02]] },
      }).kind,
    ).toBe('highlight');
    expect(() => parseReaderAnnotation('pdf', { kind: 'highlight', anchor: { page: 2 } })).toThrow(
      expect.objectContaining({ detail: 'anchor' }),
    );
    const ink = { v: 1, width: 0.003, points: [[0.1, 0.2]] };
    expect(parseReaderAnnotation('pdf', { kind: 'ink', anchor: { page: 1 }, ink }).ink).toEqual(
      ink,
    );
    expect(() => parseReaderAnnotation('lesson', { kind: 'ink', anchor: {}, ink })).toThrow(
      expect.objectContaining({ detail: 'ink' }),
    );
    expect(() =>
      parseReaderAnnotation('pdf', {
        kind: 'highlight',
        anchor: { page: 1, rects: [[0, 0, 1, 1]] },
        ink,
      }),
    ).toThrow(expect.objectContaining({ detail: 'ink' }));
    // Toạ độ ngoài 0..1, sai phiên bản, nét quá lớn.
    expect(inkStrokeSchema.safeParse({ v: 1, width: 0.003, points: [[1.2, 0]] }).success).toBe(
      false,
    );
    expect(inkStrokeSchema.safeParse({ v: 2, width: 0.003, points: [[0, 0]] }).success).toBe(false);
    const huge = {
      v: 1,
      width: 0.003,
      points: Array.from({ length: 7000 }, (_, i) => [0.1234 + (i % 7) / 1e4, 0.5678]),
    };
    expect(() =>
      parseReaderAnnotation('pdf', { kind: 'ink', anchor: { page: 1 }, ink: huge }),
    ).toThrow(expect.objectContaining({ detail: 'ink' }));
  });

  it('cleanNote / kindFor', () => {
    expect(cleanNote('  ')).toBeNull();
    expect(cleanNote('x'.repeat(6000))).toHaveLength(ANNOTATION_LIMITS.noteMd);
    expect(kindFor('ink', 'note')).toBe('ink');
    expect(kindFor('highlight', 'a')).toBe('note');
    expect(newAnnotationId()).toMatch(/^[0-9a-f-]{36}$/);
  });
});

describe('anchor: ≤ 4096 byte (annotations_anchor_check), không surrogate lẻ', () => {
  /** octet_length(anchor::text) của Postgres: jsonb in ", " và ": ". */
  function pgBytes(anchor: unknown): number {
    const s = JSON.stringify(anchor).replace(
      /([,:])(?=(?:[^"\\]|\\.|"(?:[^"\\]|\\.)*")*$)/g,
      '$1 ',
    );
    return new TextEncoder().encode(s).length;
  }
  const rects50 = Array.from(
    { length: ANNOTATION_LIMITS.rects },
    (_, i) =>
      [0.123456, (i % 20) * 0.04567, 0.765432, 0.0234567] as [number, number, number, number],
  );

  it('anchorTextBytes không bao giờ thấp hơn cỡ thật phía Postgres', () => {
    for (const anchor of [
      { page: 1, rects: rects50, quote: '漢'.repeat(1000) },
      { quote: 'Triết: "học", a\\b\n', prefix: 'ạ'.repeat(64), heading: 'cau-1', offset: 12 },
    ]) {
      expect(anchorTextBytes(anchor)).toBeGreaterThanOrEqual(pgBytes(anchor));
    }
  });

  it('PDF: 1000 ký tự CJK + 50 khung (≈ 4,7 KB) → cắt đoạn trích cho vừa, thêm "…"', () => {
    const anchor = { page: 3, rects: rects50, quote: '漢'.repeat(1000) };
    expect(pgBytes(anchor)).toBeGreaterThan(ANCHOR_BYTES);
    const fit = fitAnchor('pdf', anchor);
    expect(pgBytes(fit)).toBeLessThanOrEqual(ANCHOR_BYTES);
    expect(fit.rects).toEqual(rects50);
    expect(fit.page).toBe(3);
    expect(fit.quote!.endsWith('…')).toBe(true);
    expect(fit.quote!.length).toBeGreaterThan(500);
    // parseReaderAnnotation (đường ghi của mọi dòng) cũng làm vậy.
    const parsed = parseReaderAnnotation('pdf', { kind: 'highlight', anchor });
    expect(pgBytes(parsed.anchor)).toBeLessThanOrEqual(ANCHOR_BYTES);
  });

  it('bài học: bỏ ngữ cảnh trước / sau trước, giữ nguyên đoạn trích khi đủ chỗ', () => {
    const anchor = {
      quote: '漢'.repeat(1000),
      // Ký tự điều khiển: 6 byte mỗi ký tự trong JSON (\u0001); heading có dấu: 3 byte mỗi ký tự.
      prefix: '\u0001'.repeat(64),
      suffix: '漢'.repeat(64),
      heading: 'ạ'.repeat(200),
      offset: 99_999_999,
    };
    expect(pgBytes(anchor)).toBeGreaterThan(ANCHOR_BYTES);
    const fit = fitAnchor('lesson', anchor);
    expect(pgBytes(fit)).toBeLessThanOrEqual(ANCHOR_BYTES);
    expect(fit.quote).toBe(anchor.quote);
    expect(fit.prefix).toBeUndefined();
    expect(fit.suffix).toBe(anchor.suffix);
    expect(fit.heading).toBe(anchor.heading);
    // Anchor vừa sẵn: trả nguyên (không đổi gì).
    const small = { quote: 'ý thức', prefix: 'Vật chất có trước, ', heading: 'cau-2' };
    expect(fitAnchor('lesson', small)).toEqual(small);
  });

  it('surrogate: clipText không tách đôi emoji; surrogate lẻ (ngữ cảnh cắt ngang emoji) bị bỏ', () => {
    expect(clipText('ab😀c', 3)).toBe('ab');
    expect(clipText('ab😀c', 4)).toBe('ab😀');
    expect(clipText('abc', 5)).toBe('abc');
    expect(wellFormedText('\uDE00 có sau')).toBe(' có sau');
    expect(wellFormedText('Trước \uD83D')).toBe('Trước ');
    expect(wellFormedText('ok 😀')).toBe('ok 😀');
    const parsed = parseReaderAnnotation('lesson', {
      kind: 'highlight',
      anchor: { quote: 'ý thức', prefix: '\uDE00 x', suffix: 'y \uD83D' },
    });
    expect(parsed.anchor).toEqual({ quote: 'ý thức', prefix: ' x', suffix: 'y ' });
  });
});

describe('khách: localStorage sv:annot:v1:guest:<itemId>', () => {
  it('đọc bỏ dòng hỏng (JSON sai, schema cũ, anchor sai), không làm hỏng cả danh sách', () => {
    localStorage.setItem(
      guestAnnotationsKey(ITEM),
      JSON.stringify([
        {
          id: 'g1',
          kind: 'highlight',
          anchor: { quote: 'a' },
          color: 'blue',
          createdAt: '2026-12-02',
        },
        {
          id: 'g2',
          kind: 'highlight',
          anchor: { page: 3 },
          color: 'blue',
          createdAt: '2026-12-01',
        },
        { nope: true },
        {
          id: 'g3',
          kind: 'note',
          anchor: { quote: 'b' },
          color: 'lạ',
          noteMd: 'n',
          createdAt: '2026-12-01',
        },
      ]),
    );
    const list = readGuestAnnotations(ITEM, 'lesson');
    expect(list.map((a) => a.id)).toEqual(['g3', 'g1']);
    expect(list[0]).toMatchObject({ color: 'yellow', kind: 'note', noteMd: 'n' });
    expect(guestAnnotationCount(ITEM, 'lesson')).toBe(2);
    localStorage.setItem(guestAnnotationsKey(ITEM), '{hỏng');
    expect(readGuestAnnotations(ITEM, 'lesson')).toEqual([]);
  });

  it('thêm / sửa / xoá lạc quan, ghi localStorage cùng schema', async () => {
    const { Wrapper, client } = wrapper();
    const { result } = renderHook(
      () => ({
        list: useItemAnnotations(ITEM, 'lesson', 'guest'),
        add: useAddAnnotation(ITEM, 'lesson', 'guest'),
        update: useUpdateAnnotation(ITEM, 'lesson', 'guest'),
        remove: useDeleteAnnotation(ITEM, 'lesson', 'guest'),
        clear: useClearItemAnnotations(ITEM, 'lesson', 'guest'),
      }),
      { wrapper: Wrapper },
    );
    await waitFor(() => expect(result.current.list.isSuccess).toBe(true));
    const id = newAnnotationId();
    await act(() =>
      result.current.add.mutateAsync({
        id,
        kind: 'highlight',
        anchor: { quote: 'đoạn', heading: 'cau-1' },
        color: 'green',
      }),
    );
    expect(readGuestAnnotations(ITEM, 'lesson')).toMatchObject([{ id, color: 'green' }]);
    expect(
      client.getQueryData<ReaderAnnotation[]>(queryKeys.annotations.item(ITEM, 'guest')),
    ).toHaveLength(1);

    await act(() => result.current.update.mutateAsync({ id, noteMd: 'ghi chú', color: 'pink' }));
    expect(readGuestAnnotations(ITEM, 'lesson')[0]).toMatchObject({
      kind: 'note',
      noteMd: 'ghi chú',
      color: 'pink',
    });
    await act(() => result.current.update.mutateAsync({ id, noteMd: '' }));
    expect(readGuestAnnotations(ITEM, 'lesson')[0]).toMatchObject({
      kind: 'highlight',
      noteMd: null,
    });

    await act(() => result.current.remove.mutateAsync(id));
    expect(localStorage.getItem(guestAnnotationsKey(ITEM))).toBeNull();
    expect(client.getQueryData(queryKeys.annotations.item(ITEM, 'guest'))).toEqual([]);

    // Đầy giới hạn của khách → annotation_limit, bản lạc quan bị gỡ.
    localStorage.setItem(
      guestAnnotationsKey(ITEM),
      JSON.stringify(
        Array.from({ length: GUEST_ANNOTATION_LIMIT }, (_, i) => ({
          id: `g${i}`,
          kind: 'highlight',
          anchor: { quote: `q${i}` },
          color: 'yellow',
          createdAt: '2026-12-01',
        })),
      ),
    );
    await act(() =>
      client.invalidateQueries({ queryKey: queryKeys.annotations.item(ITEM, 'guest') }),
    );
    await expect(
      result.current.add.mutateAsync({
        id: newAnnotationId(),
        kind: 'highlight',
        anchor: { quote: 'z' },
        color: 'blue',
      }),
    ).rejects.toMatchObject({ code: 'annotation_limit' });
    expect(
      client.getQueryData<ReaderAnnotation[]>(queryKeys.annotations.item(ITEM, 'guest')),
    ).toHaveLength(GUEST_ANNOTATION_LIMIT);
    await act(() => result.current.clear.mutateAsync());
    expect(guestAnnotationCount(ITEM, 'lesson')).toBe(0);
  });

  it('"Để sau" nhớ trong phiên', () => {
    expect(isGuestMoveDismissed(ITEM)).toBe(false);
    dismissGuestMove(ITEM);
    expect(isGuestMoveDismissed(ITEM)).toBe(true);
  });
});

describe('tài khoản', () => {
  it('đọc qua my_annotations (chỉ loại của trình đọc), bỏ dấu trang và dòng sai hình dạng', async () => {
    const f = setup({
      rpc: () => ({
        data: [
          row({ id: 'h1' }),
          row({ id: 'b1', kind: 'bookmark', anchor: { heading: 'x' } }),
          row({ id: 'bad', anchor: {} }),
        ],
      }),
    });
    const { Wrapper } = wrapper();
    const { result } = renderHook(() => useItemAnnotations(ITEM, 'lesson', 'account'), {
      wrapper: Wrapper,
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.map((a) => a.id)).toEqual(['h1']);
    expect(f.rpcCalls).toEqual([
      { fn: 'my_annotations', args: { p_item_id: ITEM, p_kinds: ['highlight', 'note', 'ink'] } },
    ]);
  });

  it('thêm: insert với id do máy sinh; lỗi server → gỡ bản lạc quan', async () => {
    let fail = false;
    const f = setup({
      rpc: () => ({ data: [] }),
      from: (q) => {
        if (fail) return { error: { code: 'P0001', message: 'annotation_limit' } };
        const insert = q.ops.find(([op]) => op === 'insert');
        const rows = insert?.[1] as Record<string, unknown>[];
        return {
          data: rows.map((r) => ({ ...row(), ...r, created_at: 'srv', updated_at: 'srv' })),
        };
      },
    });
    const { Wrapper, client } = wrapper();
    const { result } = renderHook(
      () => ({
        list: useItemAnnotations(ITEM, 'lesson', 'account'),
        add: useAddAnnotation(ITEM, 'lesson', 'account'),
      }),
      { wrapper: Wrapper },
    );
    await waitFor(() => expect(result.current.list.isSuccess).toBe(true));
    const id = newAnnotationId();
    await act(() =>
      result.current.add.mutateAsync({
        id,
        kind: 'highlight',
        anchor: { quote: 'q' },
        color: 'blue',
      }),
    );
    const insert = f.queries.find((q) => q.ops.some(([op]) => op === 'insert'));
    expect(insert?.table).toBe('annotations');
    expect(insert?.ops.find(([op]) => op === 'insert')?.[1]).toEqual([
      {
        id,
        item_id: ITEM,
        kind: 'highlight',
        anchor: { quote: 'q' },
        color: 'blue',
        note_md: null,
        ink: null,
      },
    ]);
    expect(
      client.getQueryData<ReaderAnnotation[]>(queryKeys.annotations.item(ITEM, 'account')),
    ).toMatchObject([{ id, createdAt: 'srv' }]);

    fail = true;
    await expect(
      result.current.add.mutateAsync({
        id: newAnnotationId(),
        kind: 'highlight',
        anchor: { quote: 'r' },
        color: 'blue',
      }),
    ).rejects.toMatchObject({ code: 'annotation_limit' });
    expect(
      client.getQueryData<ReaderAnnotation[]>(queryKeys.annotations.item(ITEM, 'account')),
    ).toHaveLength(1);
  });

  it('sửa ghi chú gửi note_md + kind và không đụng nét vẽ; đổi màu chỉ gửi color', async () => {
    const f = setup({ rpc: () => ({ data: [row({ id: 'h1' })] }), from: () => ({ data: null }) });
    const { Wrapper } = wrapper();
    const { result } = renderHook(() => useUpdateAnnotation(ITEM, 'lesson', 'account'), {
      wrapper: Wrapper,
    });
    await act(() => result.current.mutateAsync({ id: 'h1', noteMd: ' ý ' }));
    await act(() => result.current.mutateAsync({ id: 'h1', color: 'purple' }));
    expect(f.queries.map((q) => q.ops)).toEqual([
      [
        ['update', { note_md: 'ý', kind: 'note' }],
        ['eq', 'id', 'h1'],
        ['neq', 'kind', 'ink'],
      ],
      [
        ['update', { color: 'purple' }],
        ['eq', 'id', 'h1'],
      ],
    ]);
  });

  it('xoá mọi ghi chú của mục: delete_my_annotations(item, loại của trình đọc)', async () => {
    const f = setup({ rpc: () => ({ data: 3 }) });
    const { Wrapper } = wrapper();
    const { result } = renderHook(() => useClearItemAnnotations(ITEM, 'pdf', 'account'), {
      wrapper: Wrapper,
    });
    await expect(act(() => result.current.mutateAsync())).resolves.toBe(3);
    expect(f.rpcCalls).toEqual([
      {
        fn: 'delete_my_annotations',
        args: { p_item_id: ITEM, p_kinds: ['highlight', 'note', 'ink'] },
      },
    ]);
  });

  it('chuyển ghi chú khách lên tài khoản: một lệnh insert nhiều dòng, xong xoá bản trên máy', async () => {
    localStorage.setItem(
      guestAnnotationsKey(ITEM),
      JSON.stringify([
        {
          id: 'g1',
          kind: 'highlight',
          anchor: { quote: 'a' },
          color: 'blue',
          createdAt: '2026-12-01',
        },
        {
          id: 'g2',
          kind: 'note',
          anchor: { quote: 'b' },
          color: 'pink',
          noteMd: 'n',
          createdAt: '2026-12-02',
        },
      ]),
    );
    const f = setup({ from: () => ({ data: [] }) });
    const { Wrapper } = wrapper();
    const { result } = renderHook(() => useMoveGuestAnnotations(ITEM, 'lesson'), {
      wrapper: Wrapper,
    });
    await expect(act(() => result.current.mutateAsync())).resolves.toBe(2);
    const sent = f.queries[0]?.ops.find(([op]) => op === 'insert')?.[1] as Record<
      string,
      unknown
    >[];
    expect(sent).toHaveLength(2);
    expect(sent.map((r) => r.note_md)).toEqual([null, 'n']);
    expect(sent.every((r) => r.id !== 'g1' && r.id !== 'g2')).toBe(true);
    expect(localStorage.getItem(guestAnnotationsKey(ITEM))).toBeNull();
  });
});

describe('/me: ghi chú của tôi', () => {
  const items = [
    {
      id: 'i1',
      title: 'Bài 1',
      slug: 'bai-1',
      type: 'lesson',
      deleted_at: null,
      spaces: { slug: 'sp', title: 'Không gian', deleted_at: null },
    },
    {
      id: 'i2',
      title: 'Tài liệu',
      slug: 'tai-lieu',
      type: 'pdf',
      deleted_at: null,
      spaces: { slug: 'sp', title: 'Không gian', deleted_at: null },
    },
    {
      id: 'i3',
      title: 'Rác',
      slug: 'rac',
      type: 'lesson',
      deleted_at: '2026-12-01',
      spaces: { slug: 'sp', title: 'Không gian', deleted_at: null },
    },
  ];

  it('groupMyNotes: gom theo mục, mục mới sửa trước, bỏ mục trong thùng rác / không còn xem được', () => {
    const groups = groupMyNotes(
      [
        row({ id: 'a', item_id: 'i1', updated_at: '2026-12-01' }),
        row({
          id: 'b',
          item_id: 'i2',
          anchor: { page: 4, rects: [[0, 0, 1, 1]], quote: 'p' },
          updated_at: '2026-12-05',
        }),
        row({ id: 'c', item_id: 'i1', kind: 'note', note_md: 'n', updated_at: '2026-12-03' }),
        row({ id: 'd', item_id: 'i3' }),
        row({ id: 'e', item_id: 'i9' }),
      ],
      items,
    );
    expect(groups.map((g) => g.itemId)).toEqual(['i2', 'i1']);
    expect(groups[0]?.notes[0]).toMatchObject({ page: 4, quote: 'p', heading: null });
    expect(groups[1]?.notes.map((n) => n.id)).toEqual(['a', 'c']);
    expect(groups[1]?.notes[0]).toMatchObject({ heading: 'cau-1', page: null });
  });

  it('useMyNotes: my_annotations(null, highlight+note) rồi hỏi items theo id (RLS)', async () => {
    const f = setup({
      rpc: () => ({ data: [row({ id: 'a', item_id: 'i1' })] }),
      from: () => ({ data: items }),
    });
    const { Wrapper } = wrapper();
    const { result } = renderHook(() => useMyNotes(), { wrapper: Wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.data?.[0]?.title).toBe('Bài 1');
    expect(f.rpcCalls[0]).toEqual({
      fn: 'my_annotations',
      args: { p_item_id: null, p_kinds: ['highlight', 'note'] },
    });
    expect(f.queries[0]?.table).toBe('items');
    expect(f.queries[0]?.ops).toContainEqual(['in', 'id', ['i1']]);
  });
});
