import { describe, expect, it } from 'vitest';
import { parseQuizInput } from './index';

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
  it('câu trả lời của Claude có nhiều khối → gộp lô', () => {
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
});
