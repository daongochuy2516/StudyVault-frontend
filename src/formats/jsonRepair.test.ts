import { describe, expect, it } from 'vitest';
import { extractJson } from './extractJson';
import { parseQuizInput } from './index';
import { repairJsonLatex } from './jsonRepair';
import { fixMathDelimitersMd } from './warnings';

/** Giá trị của "s" sau khi sửa và parse; `raw` là nội dung chuỗi như AI viết (một dấu `\`). */
const decode = (raw: string): string => {
  const { text } = repairJsonLatex(`{"s": "${raw}"}`);
  return (JSON.parse(text) as { s: string }).s;
};

describe('repairJsonLatex: bảng sửa (07 §1.6)', () => {
  it.each([
    // b, f + chữ: mọi chỗ.
    ['$\\frac{1}{2}$', '$\\frac{1}{2}$'],
    ['\\frac{1}{2} ngoài công thức', '\\frac{1}{2} ngoài công thức'],
    ['$\\beta$', '$\\beta$'],
    ['$\\forall x$', '$\\forall x$'],
    // escape sai của JSON: mọi chỗ.
    ['$\\sqrt{3}$', '$\\sqrt{3}$'],
    ['$a \\cdot b$', '$a \\cdot b$'],
    ['$\\alpha$', '$\\alpha$'],
    ['$\\{x\\}$', '$\\{x\\}$'],
    ['$a\\,b$', '$a\\,b$'],
    ['giá \\$5', 'giá \\$5'],
    ['$\\underline{x}$', '$\\underline{x}$'],
    // r, t, n + lệnh: chỉ trong công thức.
    ['$a \\times b$', '$a \\times b$'],
    ['$\\text{m}$', '$\\text{m}$'],
    ['$a \\neq b$', '$a \\neq b$'],
    ['$$\\theta = \\nabla f$$', '$$\\theta = \\nabla f$$'],
  ])('%s', (raw, expected) => {
    expect(decode(raw)).toBe(expected);
  });

  it.each([
    ['dòng 1\\ndòng 2', 'dòng 1\ndòng 2'],
    ['tab\\there', 'tab\there'],
    ['đã đúng $\\\\frac{1}{2}$', 'đã đúng $\\frac{1}{2}$'],
    ['caf\\u00e9', 'café'],
    ['nháy \\"kép\\"', 'nháy "kép"'],
    ['a\\/b', 'a/b'],
    ['$x$ rồi \\newline ngoài', '$x$ rồi \newline ngoài'],
  ])('giữ nguyên escape hợp lệ: %s', (raw, expected) => {
    expect(decode(raw)).toBe(expected);
  });

  it('không có dấu \\ → trả nguyên, không ghi sửa', () => {
    const src = '{"a": "$x^2$"}';
    expect(repairJsonLatex(src)).toEqual({ text: src, repairs: [] });
  });

  it('ghi lệnh, vị trí và dòng của mỗi chỗ sửa; không đổi số dòng', () => {
    const src = '{\n  "a": "$\\frac{1}{2}$",\n  "b": "$\\sqrt 2$"\n}';
    const r = repairJsonLatex(src);
    expect(r.repairs.map((x) => [x.seq, x.line])).toEqual([
      ['\\frac', 2],
      ['\\sqrt', 3],
    ]);
    expect(src[r.repairs[0]!.offset]).toBe('\\');
    expect(r.text.split('\n')).toHaveLength(src.split('\n').length);
  });

  it('chỉ sửa trong chuỗi; bỏ qua chú thích; chuỗi nháy đơn của JSON5', () => {
    const src = '{\n  // \\frac trong chú thích\n  a: \'$\\frac{1}{2}$\', /* \\beta */ b: "x"\n}';
    const r = repairJsonLatex(src);
    expect(r.repairs.map((x) => x.seq)).toEqual(['\\frac']);
    expect(r.text).toContain("'$\\\\frac{1}{2}$'");
    expect(r.text).toContain('// \\frac trong chú thích');
    expect(r.text).toContain('/* \\beta */');
  });
});

describe('extractJson: sửa LaTeX trước khi parse', () => {
  it('JSON.parse không còn đọc \\f thành form feed; repairs theo lô, dòng tuyệt đối', () => {
    const text = [
      '```json',
      '{"a": 1}',
      '```',
      '```json',
      '{"stem": "$\\frac{1}{2} \\times \\beta$"}',
      '```',
    ].join('\n');
    const r = extractJson(text);
    expect(r.errors).toEqual([]);
    expect(r.batches[1]).toEqual({ stem: '$\\frac{1}{2} \\times \\beta$' });
    expect(r.repairs).toEqual([{ batch: 1, seq: '\\frac', line: 5, count: 3 }]);
  });

  it('JSON5 (dấu phẩy thừa) cũng được sửa', () => {
    const r = extractJson('```json\n{"s": "$\\sqrt{2}$",}\n```');
    expect(r.errors).toEqual([]);
    expect(r.batches[0]).toEqual({ s: '$\\sqrt{2}$' });
    expect(r.repairs).toHaveLength(1);
  });
});

describe('repairJsonLatex: luật mơ hồ (\\n, \\t, \\r + chữ) không làm hỏng JSON viết đúng', () => {
  const R = String.raw;
  /** Chuỗi JSON đã viết đúng (từ JSON.stringify) phải parse ra y nguyên. */
  const roundTrip = (value: string): string => {
    const { text } = repairJsonLatex(JSON.stringify({ s: value }));
    return (JSON.parse(text) as { s: string }).s;
  };

  it.each(['$$\nu = v_0 + at\n$$', `$$\ne^{i${R`\pi`}}+1=0\n$$`, '$$\ni = 1\n$$'])(
    'xuống dòng ngay sau $$ trong JSON đúng: giữ xuống dòng (%j)',
    (value) => {
      expect(roundTrip(value)).toBe(value);
      expect(repairJsonLatex(JSON.stringify({ s: value })).repairs).toEqual([]);
    },
  );

  it('đã nhân đôi đúng ở chỗ khác → \\n giữa công thức là xuống dòng', () => {
    const value = `${R`$\frac{1}{2}$`} và $$a = b\n\neq 0$$`;
    expect(roundTrip(value)).toBe(value);
  });

  it('người viết dùng một dấu \\ (có chỗ sửa chắc chắn, không có cặp \\\\) → sửa cả \\n sau $$', () => {
    expect(decode(R`$$\nu = \frac{c}{\lambda}$$`)).toBe(R`$$\nu = \frac{c}{\lambda}$$`);
  });

  it('không có dấu hiệu nào: lệnh \\neq, \\times, \\theta trong công thức vẫn sửa', () => {
    expect(decode(R`$a \neq b$, $2 \times 3$, $$\theta$$`)).toBe(
      R`$a \neq b$, $2 \times 3$, $$\theta$$`,
    );
  });

  it('xuất rồi nhập lại không mất gì: parseQuizInput(JSON.stringify(svqf)) giữ nguyên mọi câu', () => {
    const stems = [
      fixMathDelimitersMd(`Vận tốc: ${R`\[`}\n${R`\nu`} = v_0 + at\n${R`\]`}`),
      `Công thức Euler:\n\n$$\ne^{i${R`\pi`}} + 1 = 0\n$$`,
      '$$\ni = 1\n$$',
      `Tab\tthật và dòng\nmới, ${R`$\theta$ và $a \neq b$`}`,
      `$$\n${R`\nabla \cdot E = \frac{\rho}{\varepsilon_0}`}\n$$`,
    ];
    expect(stems[0]).toBe(`Vận tốc: $$\n${R`\nu`} = v_0 + at\n$$`);
    const doc = {
      format: 'studyvault.quiz',
      version: 1,
      sections: [
        {
          key: 'p1',
          title: 'P1',
          questions: stems.map((stem, i) => ({ n: i + 1, stem, options: ['x', 'y'], answer: 'A' })),
        },
      ],
    };
    for (const text of [JSON.stringify(doc), JSON.stringify(doc, null, 2)]) {
      const r = parseQuizInput(text);
      expect(r.errors).toEqual([]);
      expect(r.data?.sections[0]?.questions.map((q) => q.stem_md)).toEqual(stems);
    }
  });
});
