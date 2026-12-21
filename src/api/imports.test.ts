import { QueryClient, QueryObserver } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ImportPayload } from '../features/quiz/types';
import { queryKeys } from './keys';
import { createFakeDb, type FakeHandlers } from './testing';

const h = vi.hoisted(() => ({ handlers: {} as FakeHandlers, db: null as unknown }));

vi.mock('./client', () => ({ db: () => h.db }));

const {
  buildImportLessonPayload,
  buildImportQuizPayload,
  importLessonWithRun,
  importQuizWithRun,
  listImportRuns,
  refreshLessonAfterUndo,
  undoImportRun,
  watchItemChanges,
} = await import('./imports');

let fake: ReturnType<typeof createFakeDb>;
beforeEach(() => {
  h.handlers = {};
  fake = createFakeDb({
    rpc: (fn, args) => h.handlers.rpc?.(fn, args) ?? {},
    from: (q) => h.handlers.from?.(q) ?? {},
  });
  h.db = fake.client;
});

const run = {
  id: 'r1',
  kind: 'quiz',
  mode: 'replace_all',
  actor_id: 'u1',
  actor_name: 'Quản trị',
  source: { via: 'ai-paste', template: 'quiz-extract', templateVersion: 3, override: true },
  stats: { inserted: 2, updated: 1, deleted: 0, sections_created: 1 },
  inserted_count: 2,
  sections_created_count: 1,
  deleted_count: 0,
  snapshot_bytes: 1200,
  undoable: true,
  created_at: '2026-12-01T08:00:00Z',
  undone_at: null,
  undone_by: null,
  undone_by_name: null,
  latest: true,
  stale: false,
};

describe('listImportRuns', () => {
  it('gọi list_import_runs và parse từng dòng', async () => {
    h.handlers.rpc = () => ({ data: [run] });
    const rows = await listImportRuns('item1');
    expect(fake.rpcCalls).toEqual([{ fn: 'list_import_runs', args: { p_item_id: 'item1' } }]);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ id: 'r1', latest: true, source: { override: true } });
  });

  it('source / stats hỏng thì thành {}; khoá thiếu thì báo invalid_input', async () => {
    h.handlers.rpc = () => ({ data: [{ ...run, source: 'lạ', stats: null }] });
    const [row] = await listImportRuns('item1');
    expect(row?.source).toEqual({});
    expect(row?.stats).toEqual({});
    h.handlers.rpc = () => ({ data: [{ ...run, latest: undefined }] });
    await expect(listImportRuns('item1')).rejects.toMatchObject({ code: 'invalid_input' });
  });

  it('lỗi server đổi thành ApiError theo mã', async () => {
    h.handlers.rpc = () => ({ error: { code: 'P0001', message: 'forbidden' } });
    await expect(listImportRuns('item1')).rejects.toMatchObject({ code: 'forbidden' });
  });
});

describe('undoImportRun', () => {
  it('gửi p_force; lỗi stale / undo_conflict giữ đúng mã', async () => {
    h.handlers.rpc = () => ({ data: { restored: 1, deleted: 2, reinserted: 0 } });
    await expect(undoImportRun('r1')).resolves.toEqual({ restored: 1, deleted: 2, reinserted: 0 });
    await undoImportRun('r1', true);
    expect(fake.rpcCalls.map((c) => c.args)).toEqual([
      { p_run_id: 'r1', p_force: false },
      { p_run_id: 'r1', p_force: true },
    ]);
    for (const code of ['stale', 'undo_conflict', 'not_latest', 'already_undone', 'not_undoable']) {
      h.handlers.rpc = () => ({ error: { code: 'P0001', message: code } });
      await expect(undoImportRun('r1')).rejects.toMatchObject({ code });
    }
  });
});

describe('nhập có run_id', () => {
  const payload: ImportPayload = { title: 'Đề', language: 'vi', sections: [] };

  it('buildImportQuizPayload xin returnRunId, giữ override / saveMode', () => {
    expect(
      buildImportQuizPayload(payload, { via: 'ai-paste', override: true, saveMode: 'new_section' }),
    ).toEqual({
      ...payload,
      source: { via: 'ai-paste', override: true, saveMode: 'new_section', returnRunId: true },
    });
  });

  it('importQuizWithRun gọi import_quiz; server cũ không trả run_id vẫn được', async () => {
    h.handlers.rpc = () => ({
      data: { inserted: 1, updated: 0, deleted: 0, sections_created: 0, run_id: 'r9' },
    });
    const res = await importQuizWithRun({
      itemId: 'i1',
      payload,
      mode: 'append',
      source: { via: 'ai-paste' },
    });
    expect(res.run_id).toBe('r9');
    expect(fake.rpcCalls[0]).toMatchObject({
      fn: 'import_quiz',
      args: { p_item_id: 'i1', p_mode: 'append', p_payload: { source: { returnRunId: true } } },
    });
    h.handlers.rpc = () => ({ data: { inserted: 1, updated: 0, deleted: 0, sections_created: 0 } });
    const old = await importQuizWithRun({
      itemId: 'i1',
      payload,
      mode: 'append',
      source: { via: 'ai-paste' },
    });
    expect(old.run_id).toBeUndefined();
  });

  it('buildImportLessonPayload: thay cả bài, không khoá lạc quan, bỏ saveMode', () => {
    const body = buildImportLessonPayload(
      { body_md: '# A\n\n## B\n\nx', title: 'Bài' },
      { via: 'ai-paste', template: 'lesson-convert', templateVersion: 2, saveMode: 'new_section' },
    );
    expect(body).toMatchObject({
      body_md: '# A\n\n## B\n\nx',
      title: 'Bài',
      source: {
        via: 'ai-paste',
        template: 'lesson-convert',
        templateVersion: 2,
        returnRunId: true,
      },
    });
    expect(body.source).not.toHaveProperty('saveMode');
    expect(body).not.toHaveProperty('expected_updated_at');
  });

  it('importLessonWithRun gọi save_lesson và parse kết quả', async () => {
    h.handlers.rpc = () => ({ data: { item_id: 'l1', updated_at: 't', run_id: 'r2' } });
    const res = await importLessonWithRun({
      itemId: 'l1',
      input: { body_md: 'x' },
      source: { via: 'ai-paste' },
    });
    expect(res).toEqual({ item_id: 'l1', updated_at: 't', run_id: 'r2' });
    expect(fake.rpcCalls[0]?.fn).toBe('save_lesson');
  });
});

describe('watchItemChanges (review W5 #3)', () => {
  it('quiz trong cache đổi updated_at (vd. nhập file ở tab Xuất / Nhập) thì đọc lại lịch sử', () => {
    const qc = new QueryClient();
    qc.setQueryData(queryKeys.quizzes.detail('q1'), { item_id: 'q1', updated_at: 't1' });
    const spy = vi.spyOn(qc, 'invalidateQueries');
    const stop = watchItemChanges(qc, 'q1', 'quiz');

    qc.setQueryData(queryKeys.quizzes.detail('q1'), { item_id: 'q1', updated_at: 't1', x: 1 });
    expect(spy).not.toHaveBeenCalled();
    qc.setQueryData(queryKeys.quizzes.detail('q2'), { item_id: 'q2', updated_at: 't9' });
    expect(spy).not.toHaveBeenCalled();
    qc.setQueryData(queryKeys.lessons.detail('q1'), { item_id: 'q1', updated_at: 't9' });
    expect(spy).not.toHaveBeenCalled();

    qc.setQueryData(queryKeys.quizzes.detail('q1'), { item_id: 'q1', updated_at: 't2' });
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy).toHaveBeenCalledWith({ queryKey: queryKeys.imports.byItem('q1') });

    stop();
    qc.setQueryData(queryKeys.quizzes.detail('q1'), { item_id: 'q1', updated_at: 't3' });
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('trang soạn quiz (get_quiz_content chế độ edit) đổi updated_at thì đọc lại lịch sử', () => {
    const qc = new QueryClient();
    const edit = queryKeys.quizzes.content('q1', 'edit');
    qc.setQueryData(edit, { item_id: 'q1', updated_at: 't1' });
    const spy = vi.spyOn(qc, 'invalidateQueries');
    const stop = watchItemChanges(qc, 'q1', 'quiz');

    qc.setQueryData(edit, { item_id: 'q1', updated_at: 't1', x: 1 });
    expect(spy).not.toHaveBeenCalled();
    qc.setQueryData(queryKeys.quizzes.content('q2', 'edit'), { item_id: 'q2', updated_at: 't9' });
    expect(spy).not.toHaveBeenCalled();

    qc.setQueryData(edit, { item_id: 'q1', updated_at: 't2' });
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy).toHaveBeenCalledWith({ queryKey: queryKeys.imports.byItem('q1') });
    stop();
  });

  it('bài học: lần lưu ở trình soạn (setQueryData updated_at mới) đọc lại lịch sử', () => {
    const qc = new QueryClient();
    const spy = vi.spyOn(qc, 'invalidateQueries');
    const stop = watchItemChanges(qc, 'l1', 'lesson');
    qc.setQueryData(queryKeys.lessons.detail('l1'), { item_id: 'l1', updated_at: 't1' });
    expect(spy).toHaveBeenCalledWith({ queryKey: queryKeys.imports.byItem('l1') });
    stop();
  });
});

describe('refreshLessonAfterUndo (review W5 #8)', () => {
  it('trình soạn đang mở: đọc lại, giữ dữ liệu (không về khung xương)', async () => {
    const qc = new QueryClient();
    const key = queryKeys.lessons.detail('l1');
    const fetcher = vi.fn<() => Promise<{ updated_at: string }>>();
    fetcher.mockResolvedValue({ updated_at: 't2' });
    qc.setQueryData(key, { updated_at: 't1' });
    const observer = new QueryObserver(qc, {
      queryKey: key,
      queryFn: fetcher,
      staleTime: Infinity,
    });
    const unsubscribe = observer.subscribe(() => undefined);

    const done = refreshLessonAfterUndo(qc, 'l1');
    // Giữa lúc đọc lại: vẫn có dữ liệu cũ, không pending.
    expect(qc.getQueryState(key)?.status).toBe('success');
    expect(qc.getQueryData(key)).toEqual({ updated_at: 't1' });
    await done;
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(qc.getQueryData(key)).toEqual({ updated_at: 't2' });
    unsubscribe();
  });

  it('không ai mở: bỏ khỏi cache để lần mở sau đọc bản đã hoàn tác', async () => {
    const qc = new QueryClient();
    const key = queryKeys.lessons.detail('l1');
    qc.setQueryData(key, { updated_at: 't1' });
    await refreshLessonAfterUndo(qc, 'l1');
    expect(qc.getQueryData(key)).toBeUndefined();
  });
});
