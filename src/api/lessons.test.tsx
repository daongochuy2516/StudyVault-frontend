import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { computeToc, readingMinutes } from '../formats/svlf';
import { ApiError, errorKey, errorMessage } from './errors';
import { queryKeys } from './keys';
import {
  buildSaveLessonPayload,
  getLesson,
  isEditConflict,
  saveLesson,
  useSaveLesson,
  type Lesson,
} from './lessons';
import { createFakeDb, type FakeHandlers } from './testing';

const fake = vi.hoisted(() => ({ client: null as unknown }));
vi.mock('./client', () => ({ db: () => fake.client }));

function setup(handlers: FakeHandlers) {
  const f = createFakeDb(handlers);
  fake.client = f.client;
  return f;
}

const ITEM = '11111111-1111-4111-8111-111111111111';
const T0 = '2026-12-21T05:30:00.123456+00:00';
const T1 = '2026-12-21T05:31:00.654321+00:00';

const lessonRow = {
  item_id: ITEM,
  space_id: 'space-1',
  title: 'Bài 1',
  summary: null,
  body_md: '## Mở đầu\n\nNội dung',
  layout: 'flow',
  tags: ['triết'],
  toc: [{ depth: 2, text: 'Mở đầu', slug: 'mo-dau' }],
  reading_minutes: 1,
  updated_at: T0,
  assets: [
    {
      id: 'a1',
      name: 'so-do.png',
      item_id: null,
      storage_path: `space-1/_shared/u-so-do.png`,
      mime: 'image/png',
      width: 10,
      height: 20,
    },
  ],
};

describe('getLesson', () => {
  it('parse kết quả get_lesson; thiếu source (người học) → null', async () => {
    const f = setup({ rpc: () => ({ data: lessonRow }) });
    const lesson = await getLesson(ITEM);
    expect(f.rpcCalls).toEqual([{ fn: 'get_lesson', args: { p_item_id: ITEM } }]);
    expect(lesson.source).toBeNull();
    expect(lesson.updated_at).toBe(T0);
    expect(lesson.assets[0]?.name).toBe('so-do.png');
  });

  it('giữ source cho người sửa', async () => {
    setup({
      rpc: () => ({
        data: { ...lessonRow, source: { format: 'svlf', version: 1, via: 'ai-paste' } },
      }),
    });
    expect((await getLesson(ITEM)).source?.via).toBe('ai-paste');
  });

  it('not_found từ server → ApiError not_found', async () => {
    setup({ rpc: () => ({ error: { code: 'P0001', message: 'not_found' } }) });
    await expect(getLesson(ITEM)).rejects.toMatchObject({ code: 'not_found' });
  });

  it('jsonb sai hình dạng → invalid_input', async () => {
    setup({ rpc: () => ({ data: { ...lessonRow, layout: 'grid' } }) });
    await expect(getLesson(ITEM)).rejects.toMatchObject({ code: 'invalid_input' });
  });
});

describe('buildSaveLessonPayload', () => {
  it('có body_md mà thiếu toc / reading_minutes → tự tính', () => {
    const body = '## A\n\n### B\n\nchữ chữ chữ';
    const p = buildSaveLessonPayload({ body_md: body, tags: ['x'] }, T0);
    expect(p).toEqual({
      body_md: body,
      tags: ['x'],
      toc: computeToc(body),
      reading_minutes: readingMinutes(body),
      base_updated_at: T0,
    });
  });

  it('bỏ khoá undefined, giữ summary null, không base khi null', () => {
    const p = buildSaveLessonPayload({ layout: 'paged', summary: null, title: undefined }, null);
    expect(p).toEqual({ layout: 'paged', summary: null });
  });

  it('giữ toc truyền vào', () => {
    const toc = [{ depth: 2, text: 'X', slug: 'x' }];
    expect(buildSaveLessonPayload({ body_md: 'a', toc, reading_minutes: 7 })).toMatchObject({
      toc,
      reading_minutes: 7,
    });
  });
});

describe('saveLesson', () => {
  it('edit_conflict → isEditConflict + thông báo tiếng Việt', async () => {
    setup({ rpc: () => ({ error: { code: 'P0001', message: 'edit_conflict' } }) });
    const err = await saveLesson(ITEM, { layout: 'flow' }, T0).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(isEditConflict(err)).toBe(true);
    expect(errorKey(err)).toBe('error.editConflict');
  });

  it('invalid_input kèm detail title → thông báo riêng', async () => {
    setup({
      rpc: () => ({ error: { code: '22023', message: 'invalid_input', details: 'title' } }),
    });
    const err = await saveLesson(ITEM, { title: '' }).catch((e: unknown) => e);
    expect((err as ApiError).detail).toBe('title');
    expect(errorMessage(err)).toBe('Tiêu đề cần 1–200 ký tự.');
  });

  it('invalid_lesson kèm detail body → thông báo riêng', async () => {
    setup({
      rpc: () => ({ error: { code: 'P0001', message: 'invalid_lesson', details: 'body' } }),
    });
    const err = await saveLesson(ITEM, { body_md: 'x' }).catch((e: unknown) => e);
    expect(errorKey(err)).toBe('error.invalidLesson.body');
  });
});

describe('useSaveLesson', () => {
  let qc: QueryClient;
  let updatedAt: string;
  let saved: Record<string, unknown>[];

  function wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
  }

  beforeEach(() => {
    qc = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    qc.setQueryData<Lesson>(queryKeys.lessons.detail(ITEM), {
      ...lessonRow,
      source: null,
    } as Lesson);
    updatedAt = T0;
    saved = [];
    let n = 0;
    // Server giả nhớ trạng thái như bảng lessons.
    const row = { toc: lessonRow.toc as unknown, reading_minutes: 1 as unknown, tags: ['triết'] };
    setup({
      rpc: (_fn, args) => {
        const p = args.p_lesson as Record<string, unknown>;
        saved.push(p);
        if (p.base_updated_at && p.base_updated_at !== updatedAt)
          return { error: { code: 'P0001', message: 'edit_conflict' } };
        updatedAt = n++ === 0 ? T1 : `${T1}-${n}`;
        return {
          data: {
            item_id: ITEM,
            updated_at: updatedAt,
            toc: (row.toc = p.toc ?? row.toc),
            reading_minutes: (row.reading_minutes = p.reading_minutes ?? row.reading_minutes),
            tags: (row.tags = ((p.tags as string[] | undefined) ?? row.tags).map((t) => t.trim())),
          },
        };
      },
    });
  });

  it('lấy base từ cache, cập nhật cache sau khi lưu, lưu liên tiếp không tự xung đột', async () => {
    const { result } = renderHook(() => useSaveLesson(ITEM), { wrapper });
    await act(async () => {
      const a = result.current.mutateAsync({ body_md: '## Mới\n\nabc', tags: [' a '] });
      const b = result.current.mutateAsync({ layout: 'paged' });
      await Promise.all([a, b]);
    });
    expect(saved[0]?.base_updated_at).toBe(T0);
    expect(saved[1]?.base_updated_at).toBe(T1);
    const cached = qc.getQueryData<Lesson>(queryKeys.lessons.detail(ITEM))!;
    expect(cached.body_md).toBe('## Mới\n\nabc');
    expect(cached.layout).toBe('paged');
    expect(cached.tags).toEqual(['a']);
    expect(cached.toc).toEqual([{ depth: 2, text: 'Mới', slug: 'moi' }]);
    expect(cached.updated_at).toBe(updatedAt);
  });

  it('xung đột: lỗi edit_conflict, cache giữ nguyên; force ghi đè không gửi base', async () => {
    updatedAt = 'someone-else';
    const { result } = renderHook(() => useSaveLesson(ITEM), { wrapper });
    await act(async () => {
      await result.current.mutateAsync({ layout: 'paged' }).catch(() => undefined);
    });
    await waitFor(() => expect(isEditConflict(result.current.error)).toBe(true));
    expect(qc.getQueryData<Lesson>(queryKeys.lessons.detail(ITEM))?.updated_at).toBe(T0);

    await act(async () => {
      await result.current.mutateAsync({ layout: 'paged', force: true });
    });
    expect(saved[1]).toEqual({ layout: 'paged' });
    expect(qc.getQueryData<Lesson>(queryKeys.lessons.detail(ITEM))?.updated_at).toBe(T1);
  });

  it('đổi title → invalidate danh sách mục; cache có title mới', async () => {
    const spy = vi.spyOn(qc, 'invalidateQueries');
    const { result } = renderHook(() => useSaveLesson(ITEM), { wrapper });
    await act(async () => {
      await result.current.mutateAsync({ title: '  Bài mới ', source: { via: 'editor' } });
    });
    expect(spy).toHaveBeenCalledWith({ queryKey: queryKeys.items.all });
    const cached = qc.getQueryData<Lesson>(queryKeys.lessons.detail(ITEM))!;
    expect(cached.title).toBe('Bài mới');
    expect(cached.source).toMatchObject({ format: 'svlf', version: 1, via: 'editor' });
  });
});
