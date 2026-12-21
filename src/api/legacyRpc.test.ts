// Batch E bước 2 (026_legacy_answer_retire, D-51): get_quiz không còn trả đáp án cho người học,
// get_embedded_questions không bao giờ trả đáp án, export_quiz chỉ cho người sửa được, submit_attempt
// từ chối mode exam của người học. Quét mã nguồn: không chỗ nào gọi lại các đường cũ.
import { describe, expect, it } from 'vitest';

const sources = import.meta.glob<string>(
  [
    '/src/**/*.{ts,tsx}',
    '!/src/**/*.test.{ts,tsx}',
    // Máy chủ giả cho test (features/*/testing.ts) nhắc tên RPC nhưng không gọi Supabase.
    '!/src/**/testing.ts',
    '!/src/test/**',
    '!/src/lib/database.types.ts',
  ],
  { query: '?raw', import: 'default', eager: true },
);

/** File gọi RPC `name` (chuỗi trong nháy, đúng tên, không tính tên dài hơn như get_quiz_content). */
function callers(name: string): string[] {
  const re = new RegExp(`['"\`]${name}['"\`]`);
  return Object.entries(sources)
    .filter(([, code]) => re.test(code))
    .map(([path]) => path)
    .sort();
}

describe('RPC đáp án cũ (026)', () => {
  it('quét được mã nguồn', () => {
    expect(Object.keys(sources).length).toBeGreaterThan(100);
  });

  it('không còn gọi get_quiz (người học nhận đáp án null; dùng get_quiz_content)', () => {
    expect(callers('get_quiz')).toEqual([]);
  });

  it('export_quiz chỉ trong api/quizzes.ts (tab Nhập / xuất của trang soạn)', () => {
    expect(callers('export_quiz')).toEqual(['/src/api/quizzes.ts']);
  });

  it('get_embedded_questions chỉ trong api/embeds.ts, chấm bằng check_embedded_answers', () => {
    expect(callers('get_embedded_questions')).toEqual(['/src/api/embeds.ts']);
    expect(callers('check_embedded_answers')).toEqual(['/src/api/embeds.ts']);
  });

  it('submit_attempt chỉ trong api/progress.ts', () => {
    expect(callers('submit_attempt')).toEqual(['/src/api/progress.ts']);
  });
});
