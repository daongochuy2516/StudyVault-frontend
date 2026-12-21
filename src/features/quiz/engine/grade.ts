import type { QuizQuestion } from '../types';

/**
 * Lựa chọn của người học:
 * - single / true_false: id phương án ('a')
 * - multiple: mảng id
 * - short_text: chuỗi đã gõ
 */
export type Choice = string | string[];

export type GradeResult = 'correct' | 'wrong' | 'blank';

function asList(value: Choice | null | undefined): string[] {
  if (value == null) return [];
  return typeof value === 'string' ? [value] : value;
}

// Chấm short_text phải ra cùng kết quả với progress_grade / progress_normalize_text ở server
// (supabase/migrations/013_srs.sql), vì server chấm lại và ghi thống kê. Hai phía dùng đúng các
// tập ký tự dưới đây; bộ mẫu chung: src/test/fixtures/grade-parity.json (gradeParity.test.ts), bản
// sao của supabase/tests/013_srs.test.sql trong repo backend.

/** Khoảng trắng = \s của Postgres (ICU): \t–\r, U+001C–U+0020, NEL, NBSP, U+1680, U+2000–U+200A,
 * U+2028, U+2029, U+202F, U+205F, U+3000. Không gồm U+FEFF (khác \s của JavaScript). */
const SPACE_CLASS =
  '\\u0009-\\u000d\\u001c-\\u0020\\u0085\\u00a0\\u1680\\u2000-\\u200a\\u2028\\u2029\\u202f\\u205f\\u3000';
const SPACE_RUN = new RegExp(`[${SPACE_CLASS}]+`, 'gu');
const ONLY_SPACE = new RegExp(`^[${SPACE_CLASS}]*$`, 'u');
/** Các khối dấu kết hợp server bỏ (hẹp hơn \p{M}: chữ viết khác giữ dấu ở cả hai phía). */
// oxlint-disable-next-line no-misleading-character-class -- khoảng mã dấu kết hợp, không phải chuỗi kết hợp
const MARKS = /[\u0300-\u036f\u1ab0-\u1aff\u1dc0-\u1dff\u20d0-\u20ff\ufe20-\ufe2f]/gu;

/** Bỏ trống: không chọn gì / mảng rỗng / chuỗi chỉ có khoảng trắng (cùng tập với server). */
export function isBlank(choice: Choice | null | undefined): boolean {
  if (choice == null) return true;
  if (typeof choice === 'string') return ONLY_SPACE.test(choice);
  return choice.length === 0;
}

/** Id phương án đúng (single / true_false / multiple); short_text trả mảng rỗng. */
export function correctOptionIds(question: Pick<QuizQuestion, 'type' | 'answer'>): string[] {
  if (question.type === 'short_text') return [];
  return asList(question.answer);
}

/**
 * So đáp án tự luận ngắn, giống progress_normalize_text: NFD, bỏ dấu, đ → d, gộp khoảng trắng,
 * bỏ khoảng trắng hai đầu, rồi mới chữ thường (thứ tự này làm "İ" thành "i" ở cả hai phía).
 * Server ghim lower() vào collation ICU "und-x-icu" nên toLowerCase khớp cả sigma cuối (ΟΔΟΣ → οδος).
 */
export function normalizeShortText(text: string): string {
  return text
    .normalize('NFD')
    .replace(MARKS, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(SPACE_RUN, ' ')
    .replace(/^ | $/g, '')
    .toLowerCase();
}

export function grade(
  question: Pick<QuizQuestion, 'type' | 'answer'>,
  choice: Choice | null | undefined,
): GradeResult {
  if (isBlank(choice)) return 'blank';
  switch (question.type) {
    case 'single':
    case 'true_false': {
      const picked = asList(choice);
      // Nhận mảng một phần tử cho chắc (dữ liệu cũ / UI dùng chung với multiple)
      if (picked.length !== 1) return 'wrong';
      return picked[0] === asList(question.answer)[0] ? 'correct' : 'wrong';
    }
    case 'multiple': {
      // Đúng khi chọn đủ và không thừa
      const picked = new Set(asList(choice));
      const expected = new Set(asList(question.answer));
      if (picked.size !== expected.size) return 'wrong';
      for (const id of expected) if (!picked.has(id)) return 'wrong';
      return 'correct';
    }
    case 'short_text': {
      if (typeof choice !== 'string') return 'wrong';
      const given = normalizeShortText(choice);
      // Chỉ còn dấu rời sau chuẩn hoá: không được khớp đáp án rỗng (dữ liệu lỗi)
      if (given === '') return 'wrong';
      return asList(question.answer).some((a) => normalizeShortText(a) === given)
        ? 'correct'
        : 'wrong';
    }
  }
}
