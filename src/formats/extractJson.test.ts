import { describe, expect, it } from 'vitest';
import { extractJson, normalizeText } from './extractJson';

describe('normalizeText', () => {
  it('bỏ BOM, khoảng trắng đầu/cuối, CRLF → LF, NFC', () => {
    const nfd = 'Triết'.normalize('NFD');
    expect(normalizeText(`\uFEFF  a\r\nb\r${nfd}  `)).toBe('a\nb\nTriết');
  });
});

describe('extractJson', () => {
  it('JSON thuần', () => {
    expect(extractJson('{"a": 1}')).toEqual({
      text: '{"a": 1}',
      batches: [{ a: 1 }],
      errors: [],
      repairs: [],
    });
  });

  it('lấy mọi khối ```json, mỗi khối một lô, bỏ khối ngôn ngữ khác', () => {
    const text = [
      'Đây là lô 1:',
      '```json',
      '{"n": 1}',
      '```',
      'Ví dụ code:',
      '```js',
      'const x = {"n": 99};',
      '```',
      'Lô 2:',
      '``` JSON',
      '{"n": 2}',
      '```',
    ].join('\n');
    expect(extractJson(text).batches).toEqual([{ n: 1 }, { n: 2 }]);
  });

  it('khối ``` không ghi ngôn ngữ chỉ nhận khi bắt đầu bằng { hoặc [', () => {
    const text = '```\nchỉ là chữ\n```\n```\n{"ok": true}\n```';
    expect(extractJson(text).batches).toEqual([{ ok: true }]);
  });

  it('rào dài hơn 3 dấu (````json) hoặc ~~~ vẫn nhận, rào đóng phải cùng loại', () => {
    const text = 'a\n````json\n{"x": 1}\n````\nb\n~~~json\n{"y": 2}\n~~~\n';
    expect(extractJson(text)).toMatchObject({ batches: [{ x: 1 }, { y: 2 }], errors: [] });
    // ``` không đóng được rào ````.
    const nested = '````json\n{"s": 1}\n```\n````';
    expect(extractJson(nested).errors).toHaveLength(1);
  });

  it('dấu \\ trước nháy trong chuỗi khi tìm } khớp', () => {
    const text = 'x {"a": "c:\\\\", "b": "}"} đuôi }';
    expect(extractJson(text)).toMatchObject({ batches: [{ a: 'c:\\', b: '}' }], errors: [] });
  });

  it('khối chưa đóng (câu trả lời bị cắt) lấy tới hết', () => {
    expect(extractJson('```json\n{"a": [1, 2]}').batches).toEqual([{ a: [1, 2] }]);
  });

  it('dấu ``` bên trong chuỗi JSON không làm vỡ khối', () => {
    const text = '```json\n{"stem": "```c\\nint x;\\n```"}\n```';
    expect(extractJson(text).batches).toEqual([{ stem: '```c\nint x;\n```' }]);
  });

  it('không có khối: lấy từ { đầu tới } khớp, bỏ qua ngoặc trong chuỗi', () => {
    const text = 'Kết quả: {"a": "}{", "b": {"c": 1}} — hết. {không phải}';
    expect(extractJson(text).batches).toEqual([{ a: '}{', b: { c: 1 } }]);
  });

  it('JSON5 dự phòng: dấu phẩy thừa, chú thích, nháy đơn, khoá không nháy', () => {
    const text = "{\n  // chú thích\n  a: 'x',\n  b: [1, 2,],\n  /* khối */ \"c\": 'it\\'s {',\n}";
    expect(extractJson(text)).toMatchObject({
      batches: [{ a: 'x', b: [1, 2], c: "it's {" }],
      errors: [],
    });
  });

  it('chuẩn hoá NFC trước khi parse', () => {
    const nfd = '{"t": "Vật chất"}'.normalize('NFD');
    const { batches } = extractJson(nfd);
    expect(batches).toEqual([{ t: 'Vật chất' }]);
  });

  it('E_JSON kèm dòng/cột trong văn bản đã chuẩn hoá và 2 dòng mỗi phía', () => {
    const text = ['Lời dẫn', '```json', '{', '  "a": 1,', '  "b" 2', '}', '```', 'Kết'].join('\n');
    const { batches, errors } = extractJson(text);
    expect(batches).toEqual([]);
    expect(errors).toHaveLength(1);
    const e = errors[0];
    expect(e).toMatchObject({ code: 'E_JSON', path: '', batch: 0, line: 5, column: 7 });
    expect(e?.params).toEqual({ line: 5, column: 7 });
    expect(e?.context.map((c) => c.line)).toEqual([3, 4, 5, 6, 7]);
    expect(e?.context[2]).toEqual({ line: 5, text: '  "b" 2', startColumn: 1 });
    expect(e?.detail).toMatch(/invalid character/i);
  });

  it('E_JSON: vị trí cột đúng khi JSON nằm giữa dòng', () => {
    const { errors } = extractJson('Đây: {"a": }');
    expect(errors[0]).toMatchObject({ line: 1, column: 12, batch: 0 });
  });

  it('E_JSON: dòng dài bị cắt quanh cột lỗi', () => {
    const long = `{"a": "${'x'.repeat(500)}", "b": ?}`;
    const { errors } = extractJson(long);
    const ctx = errors[0]?.context[0];
    expect(ctx?.startColumn).toBeGreaterThan(1);
    expect(ctx?.text.length).toBeLessThanOrEqual(160);
    expect(ctx?.text).toContain('?');
  });

  it('một lô hỏng không chặn lô khác, lỗi ghi đúng lô', () => {
    const text = '```json\n{"a": 1}\n```\n```json\n{"b": }\n```';
    const { batches, errors } = extractJson(text);
    expect(batches).toEqual([{ a: 1 }]);
    expect(errors.map((e) => [e.batch, e.line])).toEqual([[1, 5]]);
  });

  it('không có JSON nào', () => {
    const { batches, errors } = extractJson('Xin chào');
    expect(batches).toEqual([]);
    expect(errors[0]).toMatchObject({ code: 'E_JSON', batch: null, line: 1, column: 1 });
  });
});
