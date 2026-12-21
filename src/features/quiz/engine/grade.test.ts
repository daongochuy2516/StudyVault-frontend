import { describe, expect, it } from 'vitest';
import { correctOptionIds, grade, isBlank } from './grade';
import { q } from './testing';

describe('grade', () => {
  it('single: so id', () => {
    const question = q({ id: 'x', answer: 'b' });
    expect(grade(question, 'b')).toBe('correct');
    expect(grade(question, 'a')).toBe('wrong');
    expect(grade(question, ['b'])).toBe('correct');
    expect(grade(question, undefined)).toBe('blank');
    expect(grade(question, null)).toBe('blank');
    expect(grade(question, '')).toBe('blank');
  });

  it('true_false', () => {
    const question = q({
      id: 'tf',
      type: 'true_false',
      options: [
        { id: 'a', md: 'Đúng' },
        { id: 'b', md: 'Sai' },
      ],
      answer: 'b',
    });
    expect(grade(question, 'b')).toBe('correct');
    expect(grade(question, 'a')).toBe('wrong');
  });

  it('multiple: đúng khi đủ và không thừa', () => {
    const question = q({ id: 'm', type: 'multiple', answer: ['a', 'c'] });
    expect(grade(question, ['c', 'a'])).toBe('correct');
    expect(grade(question, ['a'])).toBe('wrong'); // thiếu
    expect(grade(question, ['a', 'c', 'd'])).toBe('wrong'); // thừa
    expect(grade(question, ['a', 'd'])).toBe('wrong');
    expect(grade(question, [])).toBe('blank');
    expect(grade(question, ['a', 'a', 'c'])).toBe('correct');
  });

  it('short_text: bỏ dấu, chữ thường, gộp khoảng trắng, nhiều đáp án', () => {
    const question = q({
      id: 's',
      type: 'short_text',
      options: [],
      answer: ['Hồ Chí Minh', 'Nguyễn Ái Quốc'],
    });
    expect(grade(question, '  ho   chi minh ')).toBe('correct');
    expect(grade(question, 'NGUYỄN ÁI QUỐC')).toBe('correct');
    expect(grade(question, 'Nguyen Tat Thanh')).toBe('wrong');
    expect(grade(question, '   ')).toBe('blank');
    expect(grade(question, ['Hồ Chí Minh'])).toBe('wrong');
    // Chỉ có dấu rời: không khớp đáp án rỗng do dữ liệu lỗi
    expect(grade({ ...question, answer: [''] }, '\u0301')).toBe('wrong');
    expect(grade({ ...question, answer: ['Đà  Nẵng'] }, 'da nang')).toBe('correct');
  });

  it('isBlank / correctOptionIds', () => {
    expect(isBlank('a')).toBe(false);
    expect(isBlank([])).toBe(true);
    expect(correctOptionIds(q({ id: 'm', type: 'multiple', answer: ['b', 'd'] }))).toEqual([
      'b',
      'd',
    ]);
    expect(
      correctOptionIds(q({ id: 's', type: 'short_text', options: [], answer: ['x'] })),
    ).toEqual([]);
  });
});
