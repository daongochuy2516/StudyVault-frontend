import { describe, expect, it } from 'vitest';
import { computeToc, readingMinutes } from '../../../formats/svlf';
import { createMemoryStorage } from '../../quiz/engine';
import {
  changedFields,
  clearLessonDraft,
  draftStorageKey,
  fieldsFromLesson,
  hasErrors,
  isDirty,
  loadLessonDraft,
  restorableDraft,
  saveLessonDraft,
  validateFields,
  wordCount,
  type LessonFields,
  type StoredLessonDraft,
} from './lessonDraft';

const lesson = {
  title: 'Bài 1',
  summary: null,
  tags: ['tin-hoc'],
  layout: 'flow' as const,
  body_md: '## Mục A\n\nNội dung.',
};

const base: LessonFields = fieldsFromLesson(lesson);

function draft(fields: Partial<LessonFields> = {}): StoredLessonDraft {
  return {
    version: 1,
    itemId: 'it1',
    baseUpdatedAt: '2026-12-01T10:00:00.123456+00:00',
    savedAt: 1_700_000_000_000,
    fields: { ...base, ...fields },
  };
}

describe('fieldsFromLesson / isDirty / changedFields', () => {
  it('summary null thành chuỗi rỗng; bản vừa đọc không có gì để lưu', () => {
    expect(base.summary).toBe('');
    expect(isDirty(base, base)).toBe(false);
    expect(changedFields(base, base)).toEqual({});
  });

  it('chỉ gửi trường đã đổi; khoảng trắng thừa ở tiêu đề không tính là đổi', () => {
    expect(isDirty(base, { ...base, title: 'Bài 1  ' })).toBe(false);
    expect(changedFields(base, { ...base, title: ' Bài 2 ', summary: '  ' })).toEqual({
      title: 'Bài 2',
    });
    expect(changedFields(base, { ...base, summary: 'Mô tả' })).toEqual({ summary: 'Mô tả' });
    expect(changedFields({ ...base, summary: 'Cũ' }, base)).toEqual({ summary: null });
    expect(changedFields(base, { ...base, tags: ['a'], layout: 'paged' })).toEqual({
      tags: ['a'],
      layout: 'paged',
    });
  });

  it('đổi thân bài thì kèm toc + reading_minutes tính ở client (P4-07)', () => {
    const body = '## Một\n\n### Hai\n\nchữ chữ chữ';
    const out = changedFields(base, { ...base, body });
    expect(out.body_md).toBe(body);
    expect(out.toc).toEqual(computeToc(body));
    expect(out.toc).toHaveLength(2);
    expect(out.reading_minutes).toBe(readingMinutes(body));
  });
});

describe('validateFields', () => {
  it('bắt lỗi tiêu đề trống / quá dài, mô tả dài, thẻ, thân bài quá giới hạn', () => {
    expect(hasErrors(validateFields(base))).toBe(false);
    expect(validateFields({ ...base, title: '  ' }).title).toBe('lessonAdmin.error.titleRequired');
    expect(validateFields({ ...base, title: 'x'.repeat(201) }).title).toBe(
      'lessonAdmin.error.titleLong',
    );
    expect(validateFields({ ...base, summary: 'x'.repeat(501) }).summary).toBeDefined();
    expect(
      validateFields({ ...base, tags: Array.from({ length: 21 }, (_, i) => `t${i}`) }).tags,
    ).toBeDefined();
    expect(validateFields({ ...base, body: 'x'.repeat(500_001) }).body).toBeDefined();
  });
});

describe('bản nháp localStorage', () => {
  it('ghi rồi đọc lại đúng bản nháp của mục', () => {
    const storage = createMemoryStorage();
    expect(saveLessonDraft(storage, draft({ body: 'mới' }))).toBe(true);
    expect(loadLessonDraft(storage, 'it1')?.fields.body).toBe('mới');
    expect(loadLessonDraft(storage, 'khac')).toBeNull();
    clearLessonDraft(storage, 'it1');
    expect(loadLessonDraft(storage, 'it1')).toBeNull();
  });

  it('dữ liệu hỏng / sai dạng / của mục khác thì bỏ, không ném lỗi', () => {
    const storage = createMemoryStorage({
      [draftStorageKey('it1')]: '{không phải json',
      [draftStorageKey('it2')]: JSON.stringify({ version: 1, itemId: 'it2', fields: {} }),
      [draftStorageKey('it3')]: JSON.stringify({ ...draft(), itemId: 'it1' }),
    });
    expect(loadLessonDraft(storage, 'it1')).toBeNull();
    expect(loadLessonDraft(storage, 'it2')).toBeNull();
    expect(loadLessonDraft(storage, 'it3')).toBeNull();
    expect(loadLessonDraft(null, 'it1')).toBeNull();
  });

  it('trình duyệt chặn ghi thì trả false', () => {
    const storage = {
      ...createMemoryStorage(),
      setItem: () => {
        throw new DOMException('quota', 'QuotaExceededError');
      },
    };
    expect(saveLessonDraft(storage, draft())).toBe(false);
  });

  it('chỉ hỏi khôi phục khi bản nháp khác bản trên server', () => {
    expect(restorableDraft(draft(), lesson)).toBeNull();
    expect(restorableDraft(null, lesson)).toBeNull();
    const d = draft({ body: 'khác' });
    expect(restorableDraft(d, lesson)).toBe(d);
  });
});

it('wordCount đếm chữ (kể cả tiếng Việt có dấu)', () => {
  expect(wordCount('Xin chào thế giới 2026')).toBe(5);
  expect(wordCount('')).toBe(0);
});
