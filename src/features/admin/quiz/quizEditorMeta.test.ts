import { describe, expect, it } from 'vitest';
import {
  filterQuestions,
  matchesQuery,
  parseQuestionFilters,
  plainPreview,
  searchIndex,
  toQuizEditorTab,
} from './quizEditorMeta';
import { makeQuestion } from './testing';

const qs = [
  makeQuestion('q1', { number: 1, stem_md: 'Câu **một**', tags: ['Chương 1'] }),
  makeQuestion('q2', { number: 12, flags: ['ai_unsure'], options: [{ id: 'a', md: 'Hà Nội' }] }),
  makeQuestion('q3', { number: 3, type: 'true_false', section_id: 's2', tags: ['Chương 2'] }),
];

describe('quizEditorMeta', () => {
  it('đọc bộ lọc từ URL, bỏ giá trị lạ', () => {
    expect(
      parseQuestionFilters(new URLSearchParams('section=s2&flagged=1&q=abc&type=bogus&tag=x')),
    ).toEqual({ sectionId: 's2', flagged: true, q: 'abc', type: null, tag: 'x' });
    expect(parseQuestionFilters(new URLSearchParams('tag='))).toMatchObject({ tag: null });
    expect(toQuizEditorTab('io')).toBe('io');
    expect(toQuizEditorTab('stats')).toBe('stats');
    expect(toQuizEditorTab('x')).toBe('questions');
  });

  it('xem trước bỏ Markdown và cắt độ dài', () => {
    expect(plainPreview('**Đậm** và `mã` [link](http://x)')).toBe('Đậm và mã link');
    expect(plainPreview('a'.repeat(200), 10)).toHaveLength(10);
  });

  it('tìm không dấu ở đề, phương án, thẻ, đúng số câu', () => {
    const index = searchIndex(qs);
    expect(matchesQuery(qs[0]!, 'cau mot', index)).toBe(true);
    expect(matchesQuery(qs[1]!, 'ha noi', index)).toBe(true);
    expect(matchesQuery(qs[2]!, 'chuong 2', index)).toBe(true);
    expect(matchesQuery(qs[1]!, '12', index)).toBe(true);
    expect(matchesQuery(qs[0]!, '12', index)).toBe(false);
    // Không có index vẫn cho cùng kết quả.
    expect(matchesQuery(qs[0]!, 'cau mot')).toBe(true);
  });

  it('kết hợp bộ lọc phần, cờ, loại, thẻ', () => {
    const none = { sectionId: null, flagged: false, q: '', type: null, tag: null };
    expect(filterQuestions(qs, none)).toHaveLength(3);
    expect(filterQuestions(qs, { ...none, sectionId: 's1' }).map((q) => q.id)).toEqual([
      'q1',
      'q2',
    ]);
    expect(filterQuestions(qs, { ...none, flagged: true }).map((q) => q.id)).toEqual(['q2']);
    expect(filterQuestions(qs, { ...none, type: 'true_false' }).map((q) => q.id)).toEqual(['q3']);
    expect(filterQuestions(qs, { ...none, tag: 'Chương 1' }).map((q) => q.id)).toEqual(['q1']);
  });
});
