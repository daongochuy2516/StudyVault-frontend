import { describe, expect, it } from 'vitest';
import { extractJson, parseSvqf, type FormatIssue } from '../formats';
import { FIX_PROMPT_MAX_ISSUES, buildFixPrompt } from './fixPrompt';
import { SPEC_SVQF_RULES_SHORT } from './templates/specs';

type Q = Record<string, unknown>;

const q = (n: number, over: Q = {}): Q => ({
  n,
  stem: `Câu hỏi số ${n}?`,
  options: ['Một', 'Hai', 'Ba', 'Bốn'],
  answer: 'A',
  ...over,
});

const doc = (sections: { key?: string; title?: string; questions: Q[] }[]) => ({
  format: 'studyvault.quiz',
  version: 1,
  sections: sections.map((s, i) => ({ title: `Phần ${i + 1}`, ...s })),
});

/** Kiểm như wizard: bóc JSON rồi parseSvqf trên các lô. */
function check(batches: unknown[]) {
  const r = parseSvqf(batches);
  return { batches, errors: r.errors, warnings: r.warnings, payload: r.data };
}

const lessonOf = (text: string) => text.split('LỖI CẦN SỬA:\n')[1]?.split('\n\nNhắc lại')[0];

describe('buildFixPrompt', () => {
  it('ví dụ 08 §4.7: nhóm theo phần, gọi bằng key + n', () => {
    const c = check([
      doc([
        {
          key: 'p1',
          questions: [q(12), q(13, { answer: 'E' }), q(27, { answer: undefined })],
        },
        { key: 'p2', questions: [q(4, { type: 'multiple', answer: 'A' })] },
      ]),
    ]);
    const r = buildFixPrompt(c.errors, { batches: c.batches });
    expect(r.included).toHaveLength(3);
    expect(r.remaining).toEqual([]);
    expect(lessonOf(r.text)).toBe(
      [
        'Phần "p1":',
        '- Câu 13: "answer" là "E" nhưng chỉ có 4 phương án.',
        '- Câu 27: thiếu "answer".',
        'Phần "p2":',
        '- Câu 4: "type" là "multiple" nhưng "answer" không phải mảng chữ cái (ví dụ ["A", "C"]).',
      ].join('\n'),
    );
    expect(r.text).toContain('Hãy gửi lại CHỈ những câu bị lỗi đã sửa');
    expect(r.text).toContain(`Nhắc lại quy tắc:\n${SPEC_SVQF_RULES_SHORT}`);
    expect(r.text).not.toContain('sẽ gửi sau');
    expect(r.text).not.toContain('cả một khối JSON');
    expect(r.text).toMatchSnapshot();
  });

  it('nhiều lỗi cùng câu gộp một dòng; lỗi ở lô sau vẫn gộp vào đúng phần theo key', () => {
    const c = check([
      doc([{ key: 'p1', questions: [q(1, { stem: ' ', options: ['x'] })] }]),
      doc([
        { key: 'p2', questions: [q(1)] },
        { key: 'p1', questions: [q(2, { difficulty: 5 })] },
      ]),
    ]);
    const r = buildFixPrompt(c.errors, { batches: c.batches });
    expect(lessonOf(r.text)).toBe(
      [
        'Phần "p1":',
        '- Câu 1: "stem" (đề bài) rỗng; có 1 phương án, cần từ 2 đến 10.',
        '- Câu 2: "difficulty" chỉ được là 1, 2 hoặc 3.',
      ].join('\n'),
    );
  });

  it('phần không có key, câu không có n: gọi theo tiêu đề / vị trí', () => {
    const c = check([
      doc([{ title: 'Chương 1', questions: [{ stem: 'x', options: ['a', 'b'], answer: 'C' }] }]),
    ]);
    const r = buildFixPrompt(c.errors, { batches: c.batches });
    expect(lessonOf(r.text)).toBe(
      [
        'Phần "Chương 1" (chưa có "key"):',
        '- Câu thứ 1 trong phần (chưa có "n"): "answer" là "C" nhưng chỉ có 2 phương án.',
      ].join('\n'),
    );
  });

  it('lỗi của cả khối / cả phần đứng trước và yêu cầu gửi lại cả khối', () => {
    const c = check([
      { format: 'studyvault.quiz', version: 2, sections: [{ key: 'p1', questions: [q(1)] }] },
    ]);
    const r = buildFixPrompt(c.errors, { batches: c.batches });
    expect(lessonOf(r.text)).toBe(
      ['Khối ```json thứ 1:', '- "version" phải là 1.', 'Phần "p1":', '- Thiếu "title".'].join(
        '\n',
      ),
    );
    expect(r.text).toContain('gửi lại đầy đủ khối đó');
  });

  it('E_JSON: chỉ ra dòng hỏng', () => {
    const e = extractJson('```json\n{\n  "format": "studyvault.quiz",,\n}\n```');
    const r = buildFixPrompt(e.errors);
    expect(lessonOf(r.text)).toBe(
      'Khối ```json thứ 1:\n- Không phải JSON hợp lệ, lỗi cú pháp ở dòng «"format": "studyvault.quiz",,».',
    );
  });

  it('E_JSON: không có JSON nào → nói rõ, không trích lời Claude làm "chỗ lỗi"', () => {
    const e = extractJson('Xin lỗi, tôi không đọc được file đính kèm.\nHãy gửi lại file.');
    expect(e.errors).toHaveLength(1);
    const r = buildFixPrompt(e.errors);
    expect(lessonOf(r.text)).toBe('Toàn bộ kết quả:\n- Không tìm thấy khối ```json nào.');
    expect(buildFixPrompt(extractJson('').errors).text).toContain(
      'Không tìm thấy khối ```json nào.',
    );
  });

  it('W_MISSING_ASSET trên phương án: chỉ rõ phương án nào', () => {
    const issues: FormatIssue[] = [
      {
        code: 'W_MISSING_ASSET',
        path: 'sections[0].questions[0].options[1]',
        batch: null,
        params: { name: 'a.png' },
      },
      {
        code: 'W_MISSING_ASSET',
        path: 'sections[0].questions[0].stem',
        batch: null,
        params: { name: 'b.png' },
      },
    ];
    expect(lessonOf(buildFixPrompt(issues).text)).toBe(
      [
        'Phần thứ 1:',
        '- Câu thứ 1 trong phần (chưa có "n"): phương án B dùng ảnh "asset:a.png" chưa có; bỏ ảnh hoặc ghi đúng tên tệp; "stem" dùng ảnh "asset:b.png" chưa có; bỏ ảnh hoặc ghi đúng tên tệp.',
      ].join('\n'),
    );
  });

  it('cảnh báo trên payload đã gộp: tra key + n trong payload', () => {
    const c = check([
      doc([
        {
          key: 'p1',
          questions: [
            q(1, { stem: 'Trùng?' }),
            q(2, { stem: 'Trùng?', options: ['Một', 'Hai', 'Một', 'Tất cả đều đúng'] }),
          ],
        },
      ]),
    ]);
    expect(c.errors).toEqual([]);
    const r = buildFixPrompt(c.warnings, { payload: c.payload });
    expect(lessonOf(r.text)).toBe(
      [
        'Phần "p1":',
        '- Câu 2: đề trùng với phần "p1", câu 1; phương án C trùng với phương án A; có phương án kiểu "Tất cả đều đúng" / "Cả A và B" nhưng chưa có "lockOptions": true.',
      ].join('\n'),
    );
  });

  it(`tối đa ${FIX_PROMPT_MAX_ISSUES} lỗi; còn lại trả về và ghi "sẽ gửi sau"`, () => {
    const questions = Array.from({ length: 60 }, (_, i) => q(i + 1, { answer: 'F' }));
    const c = check([doc([{ key: 'p1', questions }])]);
    expect(c.errors).toHaveLength(60);
    const first = buildFixPrompt(c.errors, { batches: c.batches });
    expect(first.included).toHaveLength(FIX_PROMPT_MAX_ISSUES);
    expect(first.remaining).toHaveLength(10);
    expect(first.text).toContain('- Câu 50: ');
    expect(first.text).not.toContain('- Câu 51: ');
    expect(first.text).toContain('… và 10 lỗi khác, sẽ gửi sau.');

    const second = buildFixPrompt(first.remaining, { batches: c.batches });
    expect(second.included).toHaveLength(10);
    expect(second.remaining).toEqual([]);
    expect(second.text).toContain('- Câu 51: ');
    expect(second.text).toContain('- Câu 60: ');
    expect(second.text).not.toContain('sẽ gửi sau');
  });

  it('giới hạn tính theo lỗi, sau khi đã sắp theo phần / câu', () => {
    const issues: FormatIssue[] = [
      { code: 'E_REQUIRED', path: 'sections[1].questions[0].answer', batch: 0 },
      { code: 'E_REQUIRED', path: 'sections[0].questions[1].answer', batch: 0 },
      { code: 'E_REQUIRED', path: 'sections[0].questions[0].answer', batch: 0 },
    ];
    const r = buildFixPrompt(issues, { maxIssues: 2 });
    expect(r.included.map((i) => i.path)).toEqual([
      'sections[0].questions[0].answer',
      'sections[0].questions[1].answer',
    ]);
    expect(r.remaining.map((i) => i.path)).toEqual(['sections[1].questions[0].answer']);
    expect(lessonOf(r.text)).toBe(
      [
        'Phần thứ 1:',
        '- Câu thứ 1 trong phần (chưa có "n"): thiếu "answer".',
        '- Câu thứ 2 trong phần (chưa có "n"): thiếu "answer".',
        '… và 1 lỗi khác, sẽ gửi sau.',
      ].join('\n'),
    );
  });

  it('không tách lỗi của một câu ra hai prompt: cắt trước câu đó', () => {
    const issues: FormatIssue[] = [
      { code: 'E_REQUIRED', path: 'sections[0].questions[0].answer', batch: 0 },
      { code: 'E_EMPTY', path: 'sections[0].questions[1].stem', batch: 0 },
      { code: 'E_REQUIRED', path: 'sections[0].questions[1].answer', batch: 0 },
      { code: 'E_REQUIRED', path: 'sections[0].questions[2].answer', batch: 0 },
    ];
    const r = buildFixPrompt(issues, { maxIssues: 2 });
    expect(r.included.map((i) => i.path)).toEqual(['sections[0].questions[0].answer']);
    expect(r.remaining).toHaveLength(3);
    expect(lessonOf(r.text)).toBe(
      [
        'Phần thứ 1:',
        '- Câu thứ 1 trong phần (chưa có "n"): thiếu "answer".',
        '… và 3 lỗi khác, sẽ gửi sau.',
      ].join('\n'),
    );

    const next = buildFixPrompt(r.remaining, { maxIssues: 2 });
    expect(next.included.map((i) => i.path)).toEqual([
      'sections[0].questions[1].stem',
      'sections[0].questions[1].answer',
    ]);
    expect(next.remaining.map((i) => i.path)).toEqual(['sections[0].questions[2].answer']);
  });

  it('câu đầu tiên đã nhiều lỗi hơn giới hạn → lấy trọn câu đó', () => {
    const issues: FormatIssue[] = [
      { code: 'E_EMPTY', path: 'sections[0].questions[0].stem', batch: 0 },
      { code: 'E_REQUIRED', path: 'sections[0].questions[0].answer', batch: 0 },
      { code: 'E_INVALID', path: 'sections[0].questions[0].difficulty', batch: 0 },
      { code: 'E_REQUIRED', path: 'sections[0].questions[1].answer', batch: 0 },
    ];
    const r = buildFixPrompt(issues, { maxIssues: 2 });
    expect(r.included).toHaveLength(3);
    expect(r.remaining.map((i) => i.path)).toEqual(['sections[0].questions[1].answer']);
    expect(r.text).toContain('… và 1 lỗi khác, sẽ gửi sau.');
  });

  it('E_EMPTY reason normalized: nói rõ đáp án chỉ có dấu hoặc ký tự vô hình', () => {
    const r = buildFixPrompt([
      {
        code: 'E_EMPTY',
        path: 'sections[0].questions[0].answer[1]',
        params: { reason: 'normalized' },
        batch: 0,
      },
    ]);
    expect(r.text).toContain('phần tử thứ 2 của "answer" chỉ có dấu kết hợp hoặc ký tự vô hình');
    expect(r.text).not.toContain(' rỗng.');
  });

  it('không có lỗi → prompt rỗng', () => {
    expect(buildFixPrompt([])).toEqual({ text: '', included: [], remaining: [] });
  });
});
