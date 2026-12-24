import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getItem } from './items';

const h = vi.hoisted(() => ({ columns: '', quizzes: null as unknown }));
vi.mock('./client', () => ({
  db: () => ({
    from: () => ({
      select: (columns: string) => {
        h.columns = columns;
        return {
          eq: () => ({
            maybeSingle: async () => ({
              data: { id: 'i1', links: null, quizzes: h.quizzes },
              error: null,
            }),
          }),
        };
      },
    }),
  }),
}));

beforeEach(() => {
  h.columns = '';
  h.quizzes = null;
});

describe('chế độ quiz kèm danh sách mục', () => {
  it('đọc settings.modes cùng số câu', async () => {
    h.quizzes = { question_count: 3, modes: ['practice', 'exam'] };
    expect((await getItem('i1')).quizzes).toEqual({
      question_count: 3,
      modes: ['practice', 'exam'],
    });
    expect(h.columns).toContain('modes:settings->modes');
  });

  it('cài đặt không ghi chế độ = cả hai, giống server', async () => {
    for (const modes of [null, []]) {
      h.quizzes = { question_count: 3, modes };
      expect((await getItem('i1')).quizzes?.modes).toEqual(['practice', 'exam']);
    }
  });

  it('dữ liệu lạ → null (chưa rõ), không phải quiz → null', async () => {
    for (const modes of [['practice', 'x'], 'exam', 3]) {
      h.quizzes = [{ question_count: 3, modes }];
      expect((await getItem('i1')).quizzes).toEqual({ question_count: 3, modes: null });
    }
    h.quizzes = null;
    expect((await getItem('i1')).quizzes).toBeNull();
  });
});
