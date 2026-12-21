import { describe, expect, it } from 'vitest';
import { createMemoryStorage, emptyProgress, type GuestProgress } from '../quiz/engine';
import {
  MERGE_DISMISSED_KEY,
  MERGE_MAX_IDS,
  MERGE_MAX_QUIZZES,
  buildGuestImport,
  dismiss,
  dropImportedWrong,
  fingerprint,
  guestWrongCount,
  importedWrongCount,
  isDismissed,
} from './mergeGuest';
import { isGuestDataKey } from '../quiz/engine';

/** uuid giả theo số thứ tự (đủ đúng dạng để qua bộ lọc). */
const uuid = (n: number, prefix = 'a') =>
  `${prefix.padEnd(8, '0')}-0000-4000-8000-${n.toString(16).padStart(12, '0')}`;

function progress(wrong: Record<string, string[]>): GuestProgress {
  return { ...emptyProgress(), wrong };
}

describe('mergeGuest', () => {
  it('chỉ nhận id dạng uuid, bỏ trùng; đếm đúng', () => {
    const p = progress({
      [uuid(1, 'b')]: [uuid(1), uuid(1), 'cau-cu', uuid(2)],
      'quiz-cu': [uuid(3)],
      [uuid(2, 'b')]: [],
    });
    expect(guestWrongCount(p)).toBe(2);
    expect(buildGuestImport(p)).toEqual([
      { quizzes: [{ quiz_id: uuid(1, 'b'), wrong: [uuid(1), uuid(2)] }] },
    ]);
    expect(buildGuestImport(emptyProgress())).toEqual([]);
  });

  it('chia phần: ≤ 200 quiz và ≤ 10 000 id mỗi lần gọi; quiz quá lớn bị tách', () => {
    const many: Record<string, string[]> = {};
    for (let i = 0; i < MERGE_MAX_QUIZZES + 5; i++) many[uuid(i, 'b')] = [uuid(i)];
    const chunks = buildGuestImport(progress(many));
    expect(chunks.map((c) => c.quizzes.length)).toEqual([MERGE_MAX_QUIZZES, 5]);

    const huge = Array.from({ length: MERGE_MAX_IDS + 10 }, (_, i) => uuid(i));
    const split = buildGuestImport(progress({ [uuid(1, 'b')]: huge, [uuid(2, 'b')]: [uuid(1)] }));
    expect(split).toHaveLength(2);
    expect(split[0]!.quizzes[0]!.wrong).toHaveLength(MERGE_MAX_IDS);
    expect(split[1]!.quizzes.map((q) => q.wrong.length)).toEqual([10, 1]);
    for (const c of split) {
      expect(c.quizzes.reduce((n, q) => n + q.wrong.length, 0)).toBeLessThanOrEqual(MERGE_MAX_IDS);
    }
  });

  it('dấu vân tay không phụ thuộc thứ tự, đổi khi dữ liệu đổi', () => {
    const a = progress({ [uuid(1, 'b')]: [uuid(1), uuid(2)] });
    const b = progress({ [uuid(1, 'b')]: [uuid(2), uuid(1)] });
    const c = progress({ [uuid(1, 'b')]: [uuid(1), uuid(3)] });
    expect(fingerprint(a)).toBe(fingerprint(b));
    expect(fingerprint(a)).not.toBe(fingerprint(c));
    expect(fingerprint(a).startsWith('2-')).toBe(true);
  });

  it('"Để sau" nhớ theo người dùng và dấu vân tay; không thuộc dữ liệu khách', () => {
    const storage = createMemoryStorage();
    expect(isDismissed(storage, 'u1', 'x')).toBe(false);
    dismiss(storage, 'u1', 'x');
    expect(isDismissed(storage, 'u1', 'x')).toBe(true);
    expect(isDismissed(storage, 'u1', 'y')).toBe(false);
    expect(isDismissed(storage, 'u2', 'x')).toBe(false);
    storage.setItem(MERGE_DISMISSED_KEY, '{hỏng');
    expect(isDismissed(storage, 'u1', 'x')).toBe(false);
    expect(isGuestDataKey(MERGE_DISMISSED_KEY)).toBe(false);
  });
});

describe('dropImportedWrong / importedWrongCount', () => {
  it('chỉ bỏ câu sai của quiz đã nhận, so uuid không phân biệt hoa thường, giữ tuỳ chọn', () => {
    const a = uuid(1, 'a');
    const b = uuid(2, 'b');
    const p = { ...progress({ [a.toUpperCase()]: [uuid(10), uuid(11)], [b]: [uuid(12)] }) };
    const next = dropImportedWrong(p, [a]);
    expect(next.wrong).toEqual({ [b]: [uuid(12)] });
    expect(next.prefs).toBe(p.prefs);
    expect(importedWrongCount(p, [a])).toBe(2);
    expect(importedWrongCount(p, [])).toBe(0);
    expect(dropImportedWrong(p, []).wrong).toEqual(p.wrong);
  });
});
