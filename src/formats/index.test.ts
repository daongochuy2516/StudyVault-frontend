import { describe, expect, it } from 'vitest';
import { detectFormat, parseQuizInput } from './index';

const batch = (key: string, stems: string[]) =>
  [
    '```json',
    JSON.stringify(
      {
        format: 'studyvault.quiz',
        version: 1,
        sections: [
          {
            key,
            title: key.toUpperCase(),
            questions: stems.map((stem) => ({ stem, options: ['x', 'y'], answer: 'B' })),
          },
        ],
      },
      null,
      2,
    ),
    '```',
  ].join('\n');

describe('parseQuizInput', () => {
  it('câu trả lời của AI có nhiều khối → gộp lô', () => {
    const text = `Lô 1:\n${batch('p1', ['a', 'b'])}\n\nLô 2:\n${batch('p1', ['c'])}\n${batch('p2', ['d'])}`;
    const r = parseQuizInput(text);
    expect(r.source).toBe('svqf');
    expect(r.errors).toEqual([]);
    expect(r.data?.sections.map((s) => [s.key, s.questions.length])).toEqual([
      ['p1', 3],
      ['p2', 1],
    ]);
  });

  it('JSON5 (dấu phẩy thừa, chú thích) vẫn nhận', () => {
    const text = `{
      // Claude hay để dấu phẩy thừa
      format: 'studyvault.quiz', version: 1,
      sections: [{ key: 'p1', title: 'P', questions: [{ stem: 'x', options: ['a', 'b',], answer: 'A', },], },],
    }`;
    expect(parseQuizInput(text).errors).toEqual([]);
  });

  it('E_JSON dừng sớm, không kiểm SVQF', () => {
    const r = parseQuizInput('```json\n{"format": "studyvault.quiz",, }\n```');
    expect(r.data).toBeNull();
    expect(r.errors.map((e) => e.code)).toEqual(['E_JSON']);
  });

  it('JSON { banks } thuần được coi là dữ liệu cũ', () => {
    const r = parseQuizInput(
      JSON.stringify({
        banks: [{ id: 'p1', name: 'P', qs: [{ n: 1, q: 'x', o: ['a', 'b'], a: 1 }] }],
      }),
    );
    expect(r.source).toBe('legacy');
    expect(r.data?.sections[0]?.questions[0]?.answer).toBe('b');
  });

  it('truyền existingStems / assets xuống cảnh báo', () => {
    const r = parseQuizInput(batch('p1', ['Đã có']), { existingStems: ['da co'] });
    expect(r.warnings.map((w) => w.code)).toContain('W_DUP_STEM');
  });

  it('LaTeX một dấu \\ (AI hay viết) được sửa trước khi parse, báo W_LATEX_ESCAPE', () => {
    const text = [
      '```json',
      '{"format": "studyvault.quiz", "version": 1, "sections": [{"key": "p1", "title": "P", "questions": [',
      '  {"stem": "Tính $\\frac{1}{2} \\times \\sqrt{4}$", "options": ["$\\beta$", "$a \\neq b$"], "answer": "A"}',
      ']}]}',
      '```',
    ].join('\n');
    const r = parseQuizInput(text);
    expect(r.errors).toEqual([]);
    const q = r.data!.sections[0]!.questions[0]!;
    expect(q.stem_md).toBe('Tính $\\frac{1}{2} \\times \\sqrt{4}$');
    expect(q.options.map((o) => o.md)).toEqual(['$\\beta$', '$a \\neq b$']);
    expect(r.warnings.map((w) => [w.code, w.batch, w.params])).toEqual([
      ['W_LATEX_ESCAPE', 0, { seq: '\\frac', line: 3, count: 5 }],
    ]);
  });

  it('dán bảng đáp án SVAF → E_FORMAT answer_key (dùng trình nhập đề PDF)', () => {
    const svaf = { format: 'studyvault.answerkey', version: 1, sections: [] };
    const r = parseQuizInput(`${batch('p1', ['a'])}\n\`\`\`json\n${JSON.stringify(svaf)}\n\`\`\``);
    expect(r.data).toBeNull();
    expect(r.errors).toEqual([
      { code: 'E_FORMAT', path: 'format', batch: 1, params: { reason: 'answer_key' } },
    ]);
  });
});

describe('detectFormat', () => {
  it('SVQF, SVAF, dữ liệu cũ, không nhận ra', () => {
    expect(detectFormat({ format: 'studyvault.quiz' })).toBe('svqf');
    expect(detectFormat({ format: 'studyvault.answerkey' })).toBe('svaf');
    expect(detectFormat({ banks: [] })).toBe('legacy');
    expect(detectFormat({ format: 'khac' })).toBeNull();
    expect(detectFormat([])).toBeNull();
    expect(detectFormat(null)).toBeNull();
  });
});
