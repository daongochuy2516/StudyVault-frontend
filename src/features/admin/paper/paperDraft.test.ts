import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { createMemoryStorage } from '../../quiz/engine';
import { addBatch, draftKey, saveDraft, emptyDraft, setOption, setTarget } from '../import/draft';
import { PAPER_DRAFT_PREFIX, PAPER_TEMPLATE_ID, paperDraftKey, usePaperDraft } from './paperDraft';

describe('bản nháp đề PDF', () => {
  it('khoá riêng theo phạm vi, không đụng bản nháp của wizard "Nhập bằng AI"', () => {
    expect(paperDraftKey(null)).toBe(`${PAPER_DRAFT_PREFIX}new`);
    expect(paperDraftKey({ kind: 'item', id: 'q1' })).toBe(`${PAPER_DRAFT_PREFIX}item:q1`);
    const storage = createMemoryStorage();
    const scope = { kind: 'space', id: 'sp1' } as const;
    saveDraft(storage, scope, addBatch(emptyDraft(scope), 'bảng đáp án của wizard'));

    const { result, unmount } = renderHook(() => usePaperDraft(scope, storage));
    expect(result.current.draft.batches).toEqual([]);
    act(() => result.current.update((d) => addBatch(d, '{"format":"studyvault.answerkey"}')));
    expect(storage.getItem(paperDraftKey(scope))).toContain('studyvault.answerkey');
    expect(storage.getItem(draftKey(scope))).toContain('bảng đáp án của wizard');
    unmount();

    // Tải lại trang: các lô đã dán còn nguyên.
    const again = renderHook(() => usePaperDraft(scope, storage));
    expect(again.result.current.draft.batches).toHaveLength(1);
    act(() => again.result.current.clear());
    expect(storage.getItem(paperDraftKey(scope))).toBeNull();
    expect(storage.getItem(draftKey(scope))).not.toBeNull();
  });

  it('chỉ đổi tuỳ chọn prompt: tải lại vẫn còn, đổi đích sau đó không xoá bản nháp', () => {
    const storage = createMemoryStorage();
    const scope = { kind: 'space', id: 'sp1' } as const;
    const first = renderHook(() => usePaperDraft(scope, storage));
    act(() =>
      first.result.current.update((d) =>
        setOption({ ...d, templateId: PAPER_TEMPLATE_ID }, 'language', 'en'),
      ),
    );
    first.unmount();

    const again = renderHook(() => usePaperDraft(scope, storage));
    expect(again.result.current.draft.options).toEqual({ language: 'en' });
    expect(again.result.current.draft.templateId).toBe(PAPER_TEMPLATE_ID);
    act(() => again.result.current.update((d) => setTarget(d, { title: 'Đề 1' })));
    again.unmount();
    expect(storage.getItem(paperDraftKey(scope))).toContain('"language":"en"');
  });
});
