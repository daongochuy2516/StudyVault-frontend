import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import gradeParityJson from '../../../test/fixtures/grade-parity.json?raw';
import { QUESTION_TYPES, type QuizQuestion } from '../types';
import { grade, isBlank, normalizeShortText, type Choice } from './grade';
import { q } from './testing';

// P6-11: chấm ở client (grade.ts) và ở server (progress_grade, 013_srs) phải ra cùng kết quả,
// vì server chấm lại và ghi thống kê / lịch ôn. Bộ mẫu src/test/fixtures/grade-parity.json là bản
// sao nguyên văn khối JSON giữa hai dấu $fixture$ trong supabase/tests/013_srs.test.sql của repo
// backend (https://github.com/daongochuy2516/StudyVault-backend); pgTAP chạy progress_grade với
// đúng các mẫu đó và CI backend so hai bản. Sửa bộ mẫu thì sửa cả hai repo.

const caseSchema = z.object({
  type: z.enum(QUESTION_TYPES as [QuizQuestion['type'], ...QuizQuestion['type'][]]),
  answer: z.union([z.string(), z.array(z.string())]),
  choice: z.union([z.string(), z.array(z.string()), z.null()]),
  expect: z.boolean().nullable(),
  note: z.string(),
});

function fixture() {
  return z.array(caseSchema).parse(JSON.parse(gradeParityJson));
}

function question(c: z.infer<typeof caseSchema>): QuizQuestion {
  if (c.type === 'short_text')
    return q({ id: 'x', type: 'short_text', options: [], answer: c.answer });
  return q({ id: 'x', type: c.type, answer: c.answer });
}

const asBool = { correct: true, wrong: false, blank: null } as const;

describe('grade ↔ progress_grade (bộ mẫu chung)', () => {
  const cases = fixture();

  it('đọc được bộ mẫu, đủ các loại câu', () => {
    expect(cases.length).toBeGreaterThanOrEqual(30);
    expect(new Set(cases.map((c) => c.type))).toEqual(new Set(QUESTION_TYPES));
  });

  it.each(cases.map((c, i) => [i + 1, c.note, c] as const))('#%i %s', (_n, _note, c) => {
    expect(asBool[grade(question(c), c.choice as Choice | null)]).toBe(c.expect);
  });
});

describe('normalizeShortText', () => {
  it('giữ hành vi cũ với tiếng Việt', () => {
    expect(normalizeShortText('  Hồ   CHÍ\tMinh  Đà ')).toBe('ho chi minh da');
  });

  it('khoảng trắng theo tập của server, U+FEFF không phải khoảng trắng', () => {
    expect(normalizeShortText('ha\u00a0noi\u3000x\u0085y\u2028z\u001fw\u000bv')).toBe(
      'ha noi x y z w v',
    );
    expect(normalizeShortText('ha\ufeffnoi')).toBe('ha\ufeffnoi');
  });

  it('bỏ dấu trước rồi mới chữ thường (İ → i)', () => {
    expect(normalizeShortText('\u0130stanbul')).toBe('istanbul');
  });

  it('isBlank dùng cùng tập khoảng trắng', () => {
    expect(isBlank('\u0085\u001c ')).toBe(true);
    expect(isBlank('\ufeff')).toBe(false);
    expect(isBlank('')).toBe(true);
  });
});
