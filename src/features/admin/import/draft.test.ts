import { describe, expect, it } from 'vitest';
import { createMemoryStorage } from '../../quiz/engine';
import {
  DRAFT_KEY_PREFIX,
  addBatch,
  clearDraft,
  draftKey,
  emptyDraft,
  loadDraft,
  removeBatch,
  saveDraft,
  scopeFromParams,
  selectTemplate,
  setOption,
  setOverrides,
  setTarget,
} from './draft';

describe('phạm vi bản nháp', () => {
  it('lấy từ ?item= trước ?space=, id lạ thì bỏ', () => {
    expect(scopeFromParams(new URLSearchParams('item=abc-1&space=x'))).toEqual({
      kind: 'item',
      id: 'abc-1',
    });
    expect(scopeFromParams(new URLSearchParams('space=sp1'))).toEqual({ kind: 'space', id: 'sp1' });
    expect(scopeFromParams(new URLSearchParams('item=../x'))).toBeNull();
    expect(draftKey(null)).toBe(`${DRAFT_KEY_PREFIX}new`);
    expect(draftKey({ kind: 'item', id: 'i1' })).toBe('sv:import:v1:item:i1');
  });

  it('bản nháp trống nhắm đúng đích theo phạm vi', () => {
    expect(emptyDraft({ kind: 'item', id: 'i1' }).target).toMatchObject({
      kind: 'existing',
      itemId: 'i1',
    });
    expect(emptyDraft({ kind: 'space', id: 'sp1' }).target).toMatchObject({
      kind: 'new',
      spaceId: 'sp1',
    });
  });
});

describe('lưu / đọc bản nháp', () => {
  const scope = { kind: 'space' as const, id: 'sp1' };

  it('ghi rồi đọc lại đúng như cũ; xoá thì về trống', () => {
    const storage = createMemoryStorage();
    let d = selectTemplate(emptyDraft(scope), 'quiz-generate');
    d = setOption(d, 'count', '25');
    d = addBatch(d, '```json\n{}\n```');
    expect(saveDraft(storage, scope, d)).toBe(true);
    expect(loadDraft(storage, scope)).toEqual(d);
    clearDraft(storage, scope);
    expect(loadDraft(storage, scope)).toEqual(emptyDraft(scope));
  });

  it('bản nháp chưa có gì thì không ghi rác', () => {
    const storage = createMemoryStorage();
    saveDraft(storage, scope, emptyDraft(scope));
    expect(storage.length).toBe(0);
  });

  it('dữ liệu hỏng / sai version / mẫu lạ: bỏ, không ném lỗi', () => {
    const storage = createMemoryStorage({
      [draftKey(scope)]: '{ hỏng',
      [draftKey(null)]: JSON.stringify({ ...emptyDraft(null), version: 2 }),
      [draftKey({ kind: 'item', id: 'i2' })]: JSON.stringify({
        ...emptyDraft({ kind: 'item', id: 'i2' }),
        templateId: 'khong-co',
        batches: [{ id: 'b1', text: 'x', seq: 1 }],
      }),
    });
    expect(loadDraft(storage, scope)).toEqual(emptyDraft(scope));
    expect(loadDraft(storage, null)).toEqual(emptyDraft(null));
    const d = loadDraft(storage, { kind: 'item', id: 'i2' });
    expect(d.templateId).toBeNull();
    expect(d.batches).toHaveLength(1);
    expect(loadDraft(null, scope)).toEqual(emptyDraft(scope));
  });

  it('chỉnh sửa có câu không hợp lệ thì bỏ cả bản nháp (zod)', () => {
    const storage = createMemoryStorage({
      [draftKey(scope)]: JSON.stringify({
        ...emptyDraft(scope),
        overrides: [{ qid: 'p1|1|0', question: { number: 'một' }, seq: 1 }],
      }),
    });
    expect(loadDraft(storage, scope)).toEqual(emptyDraft(scope));
  });

  it('trình duyệt chặn / hết chỗ thì báo false', () => {
    const storage = createMemoryStorage();
    storage.setItem = () => {
      throw new Error('QuotaExceededError');
    };
    expect(saveDraft(storage, scope, addBatch(emptyDraft(scope), 'x'))).toBe(false);
  });
});

describe('thao tác bản nháp', () => {
  it('đổi mẫu thì tuỳ chọn về mặc định của mẫu mới; chọn lại mẫu cũ không mất tuỳ chọn', () => {
    let d = selectTemplate(emptyDraft(null), 'quiz-generate');
    expect(d.options.count).toBe(40);
    d = setOption(d, 'count', 10);
    expect(selectTemplate(d, 'quiz-generate').options.count).toBe(10);
    expect(selectTemplate(d, 'quiz-solve').options).not.toHaveProperty('count');
  });

  it('xoá lô bỏ cả chỉnh sửa trên câu lỗi của lô đó; seq tăng dần', () => {
    let d = addBatch(emptyDraft(null), 'a');
    d = addBatch(d, 'b');
    d = setOverrides(d, [
      { qid: 'err|b1|0|0|0', question: null },
      { qid: 'p1|1|0', question: null },
    ]);
    expect(d.batches.map((b) => b.seq)).toEqual([1, 2]);
    expect(d.overrides.map((o) => o.seq)).toEqual([3, 3]);
    d = removeBatch(d, 'b1');
    expect(d.batches.map((b) => b.id)).toEqual(['b2']);
    expect(d.overrides.map((o) => o.qid)).toEqual(['p1|1|0']);
  });

  it('ghi lại chỉnh sửa cùng câu thì thay bản cũ', () => {
    let d = setOverrides(emptyDraft(null), [{ qid: 'p1|1|0', question: null }]);
    d = setOverrides(d, [{ qid: 'p1|1|0', question: null }]);
    expect(d.overrides).toHaveLength(1);
    expect(d.overrides[0]?.seq).toBe(2);
  });
});

describe('phạm vi mục quiz (?item=)', () => {
  const scope = { kind: 'item' as const, id: 'itemA' };

  it('đích đã chọn khác mục của phạm vi được giữ khi tải lại', () => {
    const storage = createMemoryStorage();
    const draft = setTarget(addBatch(emptyDraft(scope), 'x'), {
      kind: 'existing',
      itemId: 'itemB',
      spaceId: 'sp2',
    });
    expect(saveDraft(storage, scope, draft)).toBe(true);
    expect(loadDraft(storage, scope).target).toMatchObject({ itemId: 'itemB', spaceId: 'sp2' });
  });

  it('đích có sẵn bị bỏ trống thì điền lại mục của phạm vi', () => {
    const storage = createMemoryStorage();
    const draft = setTarget(addBatch(emptyDraft(scope), 'x'), { itemId: null, spaceId: null });
    saveDraft(storage, scope, draft);
    expect(loadDraft(storage, scope).target).toMatchObject({ kind: 'existing', itemId: 'itemA' });
  });
});
