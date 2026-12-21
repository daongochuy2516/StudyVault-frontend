import { describe, expect, it } from 'vitest';
import { svlfIssueMessage } from '../features/admin/lesson/svlfIssueText';
import { parseInlineQuestion } from './quizEmbed';
import {
  collectSvlfWarnings,
  computeToc,
  listHeadings,
  parseSvlf,
  serializeSvlf,
  SVLF_VERSION,
} from './svlf';

// P6-16: SVLF v2 (khối :::quiz). Parser nhận v1 và v2; :::quiz trong v1 → W_QUIZ_V1.

const doc = (version: number, body: string) =>
  `---\nformat: studyvault.lesson\nversion: ${version}\ntitle: Bài\n---\n\n${body}`;

const INLINE_OK = [
  ':::quiz',
  '{',
  '  "stem": "Thủ đô của Việt Nam?",',
  '  "type": "short_text",',
  '  "answer": ["Hà Nội", "Ha Noi"],',
  '  "explanation": "Từ 1010."',
  '}',
  ':::',
].join('\n');

describe('parseSvlf v1 / v2', () => {
  it('SVLF_VERSION vẫn là 1 cho tới bước 2 (mẫu prompt chưa đổi)', () => {
    expect(SVLF_VERSION).toBe(1);
  });

  it('nhận version 2', () => {
    const r = parseSvlf(doc(2, `## A\n\n${INLINE_OK}`));
    expect(r.errors).toEqual([]);
    expect(r.warnings).toEqual([]);
    expect(r.data?.frontMatter.version).toBe(2);
  });

  it('nhận version 1 không có :::quiz, không cảnh báo', () => {
    const r = parseSvlf(doc(1, '## A\n\nChữ.'));
    expect(r.errors).toEqual([]);
    expect(r.warnings).toEqual([]);
    expect(r.data?.frontMatter.version).toBe(1);
  });

  it('version 3 → E_FORMAT', () => {
    expect(parseSvlf(doc(3, 'x')).errors.map((e) => e.code)).toEqual(['E_FORMAT']);
  });

  it(':::quiz trong v1 → W_QUIZ_V1 ở dòng version, vẫn lưu được', () => {
    const r = parseSvlf(doc(1, ':::quiz item="qa" ref="p1/1"'));
    expect(r.errors).toEqual([]);
    expect(r.data).not.toBeNull();
    expect(r.warnings).toEqual([
      { code: 'W_QUIZ_V1', path: 'frontMatter.version', line: 3, params: { version: 2 } },
    ]);
  });

  it('khối hỏng chỉ là cảnh báo (không chặn lưu), có số dòng', () => {
    const r = parseSvlf(doc(2, 'Đoạn\n\n:::quiz item="qa"'));
    expect(r.errors).toEqual([]);
    expect(r.warnings).toEqual([
      { code: 'W_QUIZ_SYNTAX', path: 'body', line: 9, params: { reason: 'ref' } },
    ]);
  });

  it('W_QUIZ_SYNTAX kèm đoạn sai (ref / thuộc tính / item) trong params và thông điệp', () => {
    const w = collectSvlfWarnings(
      [
        ':::quiz item="qa" ref="p1/2, p1/x"',
        ':::quiz item="qa" foo="1"',
        ':::quiz item="Sai Slug" ref="p1/1"',
        ':::quiz item="qa"',
      ].join('\n'),
    );
    expect(w.map((x) => x.params)).toEqual([
      { reason: 'ref', detail: 'p1/x' },
      { reason: 'syntax', detail: 'foo' },
      { reason: 'item', detail: 'Sai Slug' },
      { reason: 'ref' },
    ]);
    expect(svlfIssueMessage(w[0]!)).toContain('“p1/x”');
    expect(svlfIssueMessage(w[1]!)).toContain('“foo”');
    expect(svlfIssueMessage(w[3]!)).not.toContain('Chỗ sai');
  });

  it('JSON hỏng → W_QUIZ_JSON ở dòng lỗi trong văn bản SVLF', () => {
    const body = [':::quiz', '{', '  "stem": "x"', '  "answer": "A"', '}', ':::'].join('\n');
    const r = parseSvlf(doc(2, body));
    const w = r.warnings.find((x) => x.code === 'W_QUIZ_JSON');
    // Thân bài bắt đầu ở dòng 7; JSON từ dòng 8; lỗi (thiếu dấu phẩy) ở dòng "answer" = dòng 10.
    expect(w?.line).toBe(10);
  });

  it('câu sai schema SVQF → W_QUIZ_QUESTION ở dòng của trường', () => {
    const body = [
      ':::quiz',
      '{',
      '  "stem": "Chọn",',
      '  "options": ["A", "B"],',
      '  "answer": "E"',
      '}',
      ':::',
    ].join('\n');
    const r = parseSvlf(doc(2, body));
    const w = r.warnings.filter((x) => x.code === 'W_QUIZ_QUESTION');
    expect(w).toHaveLength(1);
    expect(w[0]).toMatchObject({ line: 11, params: { field: 'answer', code: 'E_ANSWER_RANGE' } });
    expect(svlfIssueMessage(w[0]!)).toContain('Đáp án');
  });

  it('quá 50 tham chiếu → W_QUIZ_REFS', () => {
    const refs = Array.from({ length: 51 }, (_, i) => `p1/${i + 1}`).join(',');
    const w = collectSvlfWarnings(`:::quiz item="qa" ref="${refs}"`);
    expect(w).toEqual([{ code: 'W_QUIZ_REFS', path: 'body', line: 1, params: { max: 50 } }]);
  });

  it('mọi cảnh báo :::quiz có thông điệp tiếng Việt', () => {
    const body = [
      ':::quiz foo=1',
      ':::quiz ref="p1/1"',
      ':::quiz item="qa"',
      ':::quiz',
      '',
      ':::',
      ':::quiz',
      '{x}',
      ':::',
    ].join('\n');
    const all = [...parseSvlf(doc(1, body)).warnings];
    expect(all.map((w) => w.code).sort()).toEqual(
      [
        'W_QUIZ_JSON',
        'W_QUIZ_SYNTAX',
        'W_QUIZ_SYNTAX',
        'W_QUIZ_SYNTAX',
        'W_QUIZ_SYNTAX',
        'W_QUIZ_V1',
      ].sort(),
    );
    for (const w of all) {
      const text = svlfIssueMessage(w);
      expect(text).not.toMatch(/embeds\./);
      expect(text.length).toBeGreaterThan(10);
    }
  });
});

describe('heading và mục lục quanh khối :::quiz', () => {
  it('dòng của khối không thành heading setext / không đếm vào mục lục', () => {
    const body = ['## Mục 1', ':::quiz item="qa" ref="p1/1"', '---', '## Mục 2'].join('\n');
    expect(listHeadings(body).map((h) => h.text)).toEqual(['Mục 1', 'Mục 2']);
    expect(computeToc(body).map((e) => e.slug)).toEqual(['muc-1', 'muc-2']);
  });

  it('JSON inline không tạo heading', () => {
    const body = ['## A', ':::quiz', '{"stem": "x",', '"answer": "A"}', '===', ':::', '## B'].join(
      '\n',
    );
    expect(listHeadings(body).map((h) => h.text)).toEqual(['A', 'B']);
  });
});

describe('serializeSvlf', () => {
  const fm = {
    format: 'studyvault.lesson' as const,
    title: 'Bài',
    summary: null,
    tags: [],
    layout: 'flow' as const,
  };

  it('thân bài có :::quiz → version 2', () => {
    const text = serializeSvlf({ frontMatter: { ...fm, version: 1 }, body: INLINE_OK });
    expect(text).toContain('version: 2');
    expect(parseSvlf(text).warnings).toEqual([]);
  });

  it('không có :::quiz → giữ version của tài liệu', () => {
    expect(serializeSvlf({ frontMatter: { ...fm, version: 1 }, body: 'x' })).toContain(
      'version: 1',
    );
    expect(serializeSvlf({ frontMatter: { ...fm, version: 2 }, body: 'x' })).toContain(
      'version: 2',
    );
  });
});

describe('parseInlineQuestion', () => {
  it('đổi sang dạng engine (id phương án, đáp án theo id)', () => {
    const r = parseInlineQuestion(
      '{"stem":"Chọn chẵn","type":"multiple","options":["1","2","4"],"answer":["C","B"]}',
    );
    expect(r.ok && r.question).toMatchObject({
      type: 'multiple',
      options: [
        { id: 'a', md: '1' },
        { id: 'b', md: '2' },
        { id: 'c', md: '4' },
      ],
      answer: ['b', 'c'],
    });
  });

  it('true_false → đáp án a / b; id ổn định theo nội dung', () => {
    const a = parseInlineQuestion('{"stem":"Đúng?","type":"true_false","answer":false}');
    const b = parseInlineQuestion('{"stem":"Đúng?","type":"true_false","answer":false}');
    expect(a.ok && a.question.answer).toBe('b');
    expect(a.ok && b.ok && a.question.id === b.question.id).toBe(true);
  });

  it('mảng / chuỗi / JSON hỏng → json', () => {
    expect(parseInlineQuestion('[1]')).toMatchObject({ ok: false, kind: 'json' });
    expect(parseInlineQuestion('"x"')).toMatchObject({ ok: false, kind: 'json' });
    expect(parseInlineQuestion('{')).toMatchObject({ ok: false, kind: 'json' });
  });

  it('khoá __proto__ không đổi prototype', () => {
    const r = parseInlineQuestion(
      '{"stem":"x","options":["a","b"],"answer":"A","__proto__":{"polluted":1}}',
    );
    expect(r.ok).toBe(true);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });
});
