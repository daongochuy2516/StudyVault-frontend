import { describe, expect, it } from 'vitest';
import type { ImportPayload, ImportQuestion, QuizData } from '../../quiz/types';
import { toPreviewQuiz } from './editing';
import {
  appendClashes,
  parseNumberConflict,
  replaceImpact,
  rpcMode,
  toNewSections,
} from './saveModes';

function iq(number: number | null): ImportQuestion {
  return {
    number,
    type: 'true_false',
    stem_md: `Câu ${number ?? '?'}`,
    options: [
      { id: 'a', md: 'Đúng' },
      { id: 'b', md: 'Sai' },
    ],
    answer: 'a',
    explanation_md: null,
    lock_options: false,
    tags: [],
    difficulty: null,
    source_ref: null,
    flags: [],
  };
}

function payload(sections: Record<string, (number | null)[]>): ImportPayload {
  return {
    title: null,
    language: 'vi',
    sections: Object.entries(sections).map(([key, nums]) => ({
      key,
      title: `Phần ${key}`,
      description: null,
      questions: nums.map(iq),
    })),
  };
}

/** Quiz đích: p1 có câu 1..3, p2 có câu 1..2. */
const quiz: QuizData = toPreviewQuiz(payload({ p1: [1, 2, 3], p2: [1, 2] }));

describe('chế độ lưu của wizard', () => {
  it('"Tạo phần mới" đổi khoá đã có sang khoá chưa dùng và gọi import_quiz append', () => {
    const out = toNewSections(payload({ p1: [1], p3: [1], 'p1-2': [5] }), quiz);
    expect(out.sections.map((s) => s.key)).toEqual(['p1-2', 'p3', 'p1-2-2']);
    expect(rpcMode('new_section')).toBe('append');
    expect(rpcMode('replace_all')).toBe('replace_all');
  });

  it('"Thêm vào" báo trước phần sẽ bị từ chối vì số câu đã có', () => {
    expect(appendClashes(payload({ p1: [3, 4, null], p9: [1] }), quiz)).toEqual([
      { key: 'p1', title: 'Phần p1', count: 1 },
    ]);
    expect(appendClashes(payload({ p1: [4, 5] }), quiz)).toEqual([]);
  });

  it('thay các phần: chỉ câu không có số tương ứng bị xoá, câu cùng số sửa tại chỗ', () => {
    expect(replaceImpact(payload({ p1: [2, 3, 4, null] }), quiz, 'replace_section')).toEqual({
      deleted: 1,
      updated: 2,
      inserted: 2,
      matchedSections: 1,
      droppedSections: 0,
    });
  });

  it('thay cả quiz: xoá thêm mọi câu của phần không có trong dữ liệu mới', () => {
    expect(replaceImpact(payload({ p1: [1, 2, 3] }), quiz, 'replace_all')).toEqual({
      deleted: 2,
      updated: 3,
      inserted: 0,
      matchedSections: 1,
      droppedSections: 1,
    });
    // Câu chưa có số không giữ được câu nào của phần cùng khoá.
    expect(replaceImpact(payload({ p2: [null] }), quiz, 'replace_section').deleted).toBe(2);
  });

  it('đọc chi tiết number_conflict', () => {
    expect(parseNumberConflict('p1#12')).toEqual({ key: 'p1', n: '12' });
    expect(parseNumberConflict('a#b#3')).toEqual({ key: 'a#b', n: '3' });
    expect(parseNumberConflict('12')).toBeNull();
    expect(parseNumberConflict(undefined)).toBeNull();
  });
});
