import { describe, expect, it } from 'vitest';
import {
  decodeBase64Url,
  encodeBase64Url,
  formatQuizRefs,
  parseQuizAttrs,
  parseQuizRefList,
  QUIZ_EMBED_MAX_REFS,
  scanQuizBlocks,
} from './quizBlocks';

const INLINE = ['{', '  "stem": "1 + 1 = ?",', '  "options": ["1", "2"],', '  "answer": "B"', '}'];

describe('scanQuizBlocks', () => {
  it('không có :::quiz → mảng rỗng', () => {
    expect(scanQuizBlocks('## A\n\nchữ ::: khác')).toEqual([]);
  });

  it('dạng tham chiếu: một dòng, chuẩn hoá slug / khoá phần, bỏ trùng', () => {
    const body = 'Đoạn.\n:::quiz item="Trac-Nghiem" ref="P1/12, p1/13,p1/12"\nTiếp.';
    expect(scanQuizBlocks(body)).toEqual([
      {
        kind: 'ref',
        start: 1,
        end: 2,
        prefix: '',
        indent: '',
        item: 'trac-nghiem',
        refs: [
          { section: 'p1', number: 12 },
          { section: 'p1', number: 13 },
        ],
      },
    ]);
  });

  it('dạng tham chiếu: dòng ::: ngay sau thuộc khối', () => {
    const [b] = scanQuizBlocks(":::quiz item=qa ref='p2/1'\n:::\nSau");
    expect(b).toMatchObject({ kind: 'ref', start: 0, end: 2, item: 'qa' });
  });

  it('dạng inline: tới dòng :::, ghi vị trí JSON', () => {
    const body = ['Mở đầu', '', ':::quiz', ...INLINE, ':::', '', 'Kết'].join('\n');
    const [b] = scanQuizBlocks(body);
    expect(b).toMatchObject({ kind: 'inline', start: 2, end: 9, jsonStart: 3 });
    expect(b?.kind === 'inline' && JSON.parse(b.json)).toEqual({
      stem: '1 + 1 = ?',
      options: ['1', '2'],
      answer: 'B',
    });
  });

  it('inline bọc ```json: bỏ fence bọc ngoài', () => {
    const body = [':::quiz', '```json', ...INLINE, '```', ':::'].join('\n');
    const [b] = scanQuizBlocks(body);
    expect(b).toMatchObject({ kind: 'inline', jsonStart: 2, end: 9 });
    expect(b?.kind === 'inline' && b.json.startsWith('{')).toBe(true);
  });

  it('khối trong code fence không bị đụng tới', () => {
    const body = [
      '```markdown',
      ':::quiz item="qa" ref="p1/1"',
      '```',
      '~~~',
      ':::quiz',
      '~~~',
      ':::quiz item="qb" ref="p1/2"',
    ].join('\n');
    const blocks = scanQuizBlocks(body);
    expect(blocks).toHaveLength(1);
    expect(blocks[0]).toMatchObject({ kind: 'ref', item: 'qb', start: 6 });
  });

  it('fence dài hơn: ``` bên trong ```` không đóng nhầm', () => {
    const body = [
      '````md',
      '```',
      ':::quiz item="qa" ref="p1/1"',
      '```',
      '````',
      ':::quiz item="qz" ref="p1/1"',
    ].join('\n');
    expect(scanQuizBlocks(body).map((b) => b.start)).toEqual([5]);
  });

  it('trong callout / trích dẫn lồng nhau: giữ tiền tố, bỏ tiền tố khỏi JSON', () => {
    const body = [
      '> [!NOTE]',
      '> > :::quiz',
      '> > {"stem": "Đúng?", "type": "true_false", "answer": true}',
      '> > :::',
      '> Hết.',
    ].join('\n');
    const [b] = scanQuizBlocks(body);
    expect(b).toMatchObject({ kind: 'inline', prefix: '> > ', start: 1, end: 4 });
    expect(b?.kind === 'inline' && JSON.parse(b.json)).toMatchObject({ type: 'true_false' });
  });

  it('ra khỏi trích dẫn trước dòng ::: → chưa đóng, chiếm cả dòng JSON trong trích dẫn', () => {
    const body = ['> :::quiz', '> {"stem": "x"}', 'ngoài', ':::'].join('\n');
    expect(scanQuizBlocks(body)[0]).toMatchObject({ kind: 'error', error: 'unterminated', end: 2 });
  });

  it('inline không đóng: lỗi, chiếm dòng mở và JSON ngay sau (tới heading)', () => {
    const body = ['## A', ':::quiz', '{"stem": "x"}', '## B'].join('\n');
    expect(scanQuizBlocks(body)).toEqual([
      { kind: 'error', error: 'unterminated', start: 1, end: 3, prefix: '', indent: '' },
    ]);
  });

  it('thụt 4 dấu cách (code thụt lề) không phải khối', () => {
    expect(scanQuizBlocks('    :::quiz item="qa" ref="p1/1"')).toEqual([]);
  });

  it('các lỗi cú pháp', () => {
    const errors = (src: string) => scanQuizBlocks(src).map((b) => b.kind === 'error' && b.error);
    expect(errors(':::quiz foo="x"')).toEqual(['syntax']);
    expect(errors(':::quiz item="qa"')).toEqual(['ref']);
    expect(errors(':::quiz ref="p1/1"')).toEqual(['item']);
    expect(errors(':::quiz item="Không hợp lệ" ref="p1/1"')).toEqual(['item']);
    expect(errors(':::quiz item="qa" ref="p1"')).toEqual(['ref']);
    expect(errors(':::quiz item="qa" ref="p1/0"')).toEqual(['ref']);
    expect(errors(':::quiz item="qa" ref=""')).toEqual(['ref']);
    expect(errors(':::quiz\n\n:::')).toEqual(['empty']);
    expect(errors(':::quizz item="qa" ref="p1/1"')).toEqual([]);
  });

  it(`quá ${QUIZ_EMBED_MAX_REFS} tham chiếu → refs_limit`, () => {
    const refs = Array.from({ length: QUIZ_EMBED_MAX_REFS + 1 }, (_, i) => `p1/${i + 1}`).join(',');
    expect(scanQuizBlocks(`:::quiz item="qa" ref="${refs}"`)[0]).toMatchObject({
      kind: 'error',
      error: 'refs_limit',
    });
    const ok = Array.from({ length: QUIZ_EMBED_MAX_REFS }, (_, i) => `p1/${i + 1}`).join(',');
    expect(scanQuizBlocks(`:::quiz item="qa" ref="${ok}"`)[0]?.kind).toBe('ref');
  });

  it('nhiều khối liên tiếp', () => {
    const body = [
      ':::quiz item="qa" ref="p1/1"',
      ':::quiz',
      '{"stem":"x"}',
      ':::',
      ':::quiz item="qb" ref="p2/3"',
    ].join('\n');
    expect(scanQuizBlocks(body).map((b) => [b.kind, b.start, b.end])).toEqual([
      ['ref', 0, 1],
      ['inline', 1, 4],
      ['ref', 4, 5],
    ]);
  });
});

describe('scanQuizBlocks: khối inline chưa đóng (đáp án không lộ thành chữ)', () => {
  const ANSWER = '{"stem":"2+2?","options":["3","4"],"answer":"B","explanation":"Vì 4"}';
  const ranges = (body: string) =>
    scanQuizBlocks(body).map((b) => [b.kind === 'error' ? b.error : b.kind, b.start, b.end]);

  it('JSON một dòng rồi heading: khối lỗi chiếm luôn dòng JSON', () => {
    expect(ranges(['Intro', '', ':::quiz', ANSWER, '', '## Next'].join('\n'))).toEqual([
      ['unterminated', 2, 4],
    ]);
  });

  it('JSON nhiều dòng (có } trong chuỗi): chiếm tới ngoặc đóng cân bằng', () => {
    const body = [':::quiz', '{', '  "stem": "a } b",', '  "answer": "A"', '}', '', 'Chữ'].join(
      '\n',
    );
    expect(ranges(body)).toEqual([['unterminated', 0, 5]]);
  });

  it('JSON bọc ```json chưa có :::: chiếm tới fence đóng', () => {
    const body = [':::quiz', '```json', ANSWER, '```', '', 'Chữ sau'].join('\n');
    expect(ranges(body)).toEqual([['unterminated', 0, 4]]);
  });

  it('fence bọc ngoài không đóng: chiếm hết vùng (Markdown sẽ hiện thành code)', () => {
    const body = [':::quiz', '```json', ANSWER, '', '## H'].join('\n');
    expect(ranges(body)).toEqual([['unterminated', 0, 3]]);
  });

  it('ngoặc không cân: chiếm tới hết đoạn JSON, đoạn sau dòng trống vẫn hiện', () => {
    const body = [':::quiz', '{"stem": "x",', '"answer": "B"', '', 'Đoạn sau', '', '## H'].join(
      '\n',
    );
    expect(ranges(body)).toEqual([['unterminated', 0, 3]]);
  });

  it('không phải JSON: chỉ chiếm dòng mở', () => {
    expect(ranges([':::quiz', 'Chữ thường', '', '## H'].join('\n'))).toEqual([
      ['unterminated', 0, 1],
    ]);
  });

  it('không nuốt đoạn văn và khối :::quiz sau (thiếu ::: đóng)', () => {
    const body = [
      ':::quiz',
      ANSWER,
      '',
      'Text',
      '',
      ':::quiz item="abc" ref="p1/1"',
      ':::',
      '',
      'More',
    ].join('\n');
    expect(ranges(body)).toEqual([
      ['unterminated', 0, 2],
      ['ref', 5, 7],
    ]);
  });

  it('dòng mở :::quiz khác trước dòng ::: → khối trước chưa đóng', () => {
    const body = [':::quiz', ANSWER, ':::quiz', ANSWER, ':::'].join('\n');
    expect(ranges(body)).toEqual([
      ['unterminated', 0, 2],
      ['inline', 2, 5],
    ]);
  });

  it('khối đóng đúng vẫn như cũ (kể cả bọc ```json, dòng trống bên trong)', () => {
    const body = [':::quiz', '', '```json', '{', '', '"stem": "x"', '}', '```', ':::'].join('\n');
    const [b] = scanQuizBlocks(body);
    expect(b).toMatchObject({ kind: 'inline', start: 0, end: 9, jsonStart: 3 });
  });
});

describe('scanQuizBlocks: fence trong trích dẫn / callout, CRLF', () => {
  it('fence trong callout: khối bên trong không bị đụng tới', () => {
    expect(scanQuizBlocks('> ```md\n> :::quiz item="abc" ref="p1/1"\n> ```')).toEqual([]);
    const nested = [
      '> [!TIP]',
      '> > ~~~',
      '> > :::quiz',
      '> > ~~~',
      '> > :::quiz item="qb" ref="p1/2"',
    ];
    expect(scanQuizBlocks(nested.join('\n')).map((b) => b.start)).toEqual([4]);
  });

  it('fence trong trích dẫn kết thúc khi ra khỏi trích dẫn', () => {
    const body = ['> ```', '> code', '', ':::quiz item="qa" ref="p1/1"'].join('\n');
    expect(scanQuizBlocks(body)).toMatchObject([{ kind: 'ref', start: 3 }]);
  });

  it('thân bài CRLF vẫn nhận khối', () => {
    const body = 'Đoạn\r\n\r\n:::quiz item="qa" ref="p1/1"\r\n:::\r\n```\r\n:::quiz\r\n```\r\n';
    expect(scanQuizBlocks(body)).toMatchObject([{ kind: 'ref', item: 'qa', start: 2, end: 4 }]);
  });
});

describe('parseQuizAttrs / parseQuizRefList', () => {
  it('nháy đơn, nháy kép, nháy cong, không nháy', () => {
    const r = parseQuizAttrs(` item=“qa” ref='p1/1, p1/2'`);
    expect(r.ok && Object.fromEntries(r.values)).toEqual({ item: 'qa', ref: 'p1/1, p1/2' });
    const plain = parseQuizAttrs('item=qa ref=p1/1');
    expect(plain.ok && plain.values.get('ref')).toBe('p1/1');
  });

  it('thuộc tính trùng / thiếu giá trị / nháy không đóng', () => {
    expect(parseQuizAttrs('item="a" item="b"').ok).toBe(false);
    expect(parseQuizAttrs('item').ok).toBe(false);
    expect(parseQuizAttrs('item="a').ok).toBe(false);
  });

  it('lỗi kèm đoạn sai đúng như người soạn viết (hiện trong cảnh báo)', () => {
    const detail = (src: string) => {
      const r = parseQuizAttrs(src);
      return r.ok ? null : r.detail;
    };
    expect(detail('item="a" foo="x"')).toBe('foo');
    expect(detail('Item="a" ITEM="b"')).toBe('ITEM');
    expect(detail('item')).toBe('item');
    expect(detail('ref="p1/1')).toBe('ref="p1/1');
    expect(detail('item="a" ?? x')).toBe('?? x');
  });

  it('ref: dấu chấm phẩy, khoảng trắng quanh dấu /', () => {
    const r = parseQuizRefList('p1 / 2; s_2/10');
    expect(r.ok && formatQuizRefs(r.refs)).toBe('p1/2,s_2/10');
  });
});

describe('base64url', () => {
  it('khứ hồi chuỗi có dấu và ký tự ngoài BMP', () => {
    const text = '{"stem":"Hà Nội — 𝑥² ✓ <script>"}';
    const enc = encodeBase64Url(text);
    expect(enc).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(decodeBase64Url(enc)).toBe(text);
  });

  it('sai bảng chữ / độ dài / UTF-8 hỏng → null', () => {
    expect(decodeBase64Url('abc+')).toBeNull();
    expect(decodeBase64Url('a"b')).toBeNull();
    expect(decodeBase64Url('abcde')).toBeNull();
    expect(decodeBase64Url('_w')).toBeNull(); // byte 0xFF: không phải UTF-8
  });
});
