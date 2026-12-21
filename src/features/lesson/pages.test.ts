import { describe, expect, it } from 'vitest';
import { listHeadings } from '../../formats/svlf';
import {
  A4,
  collectDefinitions,
  headingRenames,
  namespaceId,
  sheetIdPrefix,
  sheetScale,
  splitPages,
  withDefinitions,
} from './pages';

describe('splitPages', () => {
  it('cắt ở dòng <!-- pagebreak -->, bỏ dòng ngắt, nhớ số dòng', () => {
    const body = 'Một\n\n<!-- pagebreak -->\n\nHai\n  <!--   PAGEBREAK   -->  \nBa';
    const pages = splitPages(body);
    expect(pages.map((p) => p.source.trim())).toEqual(['Một', 'Hai', 'Ba']);
    expect(pages.map((p) => [p.startLine, p.endLine])).toEqual([
      [0, 2],
      [3, 5],
      [6, 7],
    ]);
  });

  it('không cắt trong khối code ``` / ~~~ (kể cả fence dài hơn, đóng bằng fence đủ dài)', () => {
    const body = [
      'Trước',
      '````md',
      '<!-- pagebreak -->',
      '```',
      '<!-- pagebreak -->',
      '````',
      '~~~',
      '<!-- pagebreak -->',
      '~~~',
      '<!-- pagebreak -->',
      'Sau',
    ].join('\n');
    const pages = splitPages(body);
    expect(pages).toHaveLength(2);
    expect(pages[0]!.source).toContain('````md\n<!-- pagebreak -->');
    expect(pages[1]!.source).toBe('Sau');
  });

  it('thụt ≥ 4 dấu cách (khối code thụt) hoặc có chữ khác cùng dòng thì không cắt', () => {
    expect(splitPages('A\n\n    <!-- pagebreak -->\n\nB')).toHaveLength(1);
    expect(splitPages('A <!-- pagebreak --> B')).toHaveLength(1);
  });

  it('tờ rỗng (ngắt liền nhau, ở đầu / cuối) bị bỏ; không có chữ thì một tờ', () => {
    const pages = splitPages(
      '<!-- pagebreak -->\nA\n<!-- pagebreak -->\n\n<!-- pagebreak -->\nB\n<!-- pagebreak -->',
    );
    expect(pages.map((p) => p.source.trim())).toEqual(['A', 'B']);
    expect(splitPages('')).toEqual([{ source: '', startLine: 0, endLine: 1 }]);
    expect(splitPages('Chỉ một tờ')).toHaveLength(1);
  });

  it('fence backtick có backtick trong info string không phải fence', () => {
    const pages = splitPages('``` a`b\n<!-- pagebreak -->\nC');
    expect(pages).toHaveLength(2);
  });
});

describe('headingRenames', () => {
  it('heading trùng tên ở tờ sau lấy slug của cả bài', () => {
    const body = '## Ví dụ\n\nA\n\n<!-- pagebreak -->\n\n## Ví dụ\n\n### Ví dụ\n\nB';
    const pages = splitPages(body);
    const global = listHeadings(body);
    expect(global.map((h) => h.slug)).toEqual(['vi-du', 'vi-du-1', 'vi-du-2']);
    expect(headingRenames(global, pages[0]!, listHeadings(pages[0]!.source)).size).toBe(0);
    const second = headingRenames(global, pages[1]!, listHeadings(pages[1]!.source));
    expect([...second]).toEqual([
      ['vi-du', 'vi-du-1'],
      ['vi-du-1', 'vi-du-2'],
    ]);
  });

  it('số heading lệch thì không đổi gì', () => {
    const body = '## A\n\n<!-- pagebreak -->\n\n## B';
    const pages = splitPages(body);
    const renames = headingRenames(listHeadings(body), pages[1]!, [
      { slug: 'b', index: 1 },
      { slug: 'c', index: 3 },
    ]);
    expect(renames.size).toBe(0);
  });
});

describe('sheetScale', () => {
  it('thu nhỏ cho vừa, không phóng to; chưa đo được thì 1', () => {
    expect(sheetScale(0, 1, 24)).toBe(1);
    expect(sheetScale(2000, 1, 24)).toBe(1);
    expect(sheetScale(A4.width / 2, 1, 24)).toBeCloseTo(0.5);
    expect(sheetScale(A4.width * 2 + 24, 2, 24)).toBe(1);
    expect(sheetScale(A4.width + 12, 2, 24)).toBeCloseTo(0.5);
    expect(sheetScale(10, 1, 24)).toBe(0.1);
  });
});

describe('collectDefinitions / withDefinitions (định nghĩa dùng chung giữa các tờ)', () => {
  const body = [
    'Trang 1 có chú thích[^1] và [liên kết][ref].', // 0
    '', // 1
    '<!-- pagebreak -->', // 2
    '', // 3
    'Trang 2 dùng lại[^1].', // 4
    '', // 5
    '[^1]: Chú thích một', // 6
    '    đoạn thụt thuộc chú thích.', // 7
    '', // 8
    '    Đoạn thứ hai của chú thích.', // 9
    '', // 10
    '[ref]: https://example.com "Tiêu đề"', // 11
    '[^dai]: Dòng đầu', // 12
    'dòng nối lười.', // 13
    '', // 14
    'Đoạn thường sau cùng.', // 15
  ].join('\n');

  it('lấy định nghĩa link và chú thích (kể cả đoạn thụt, dòng nối lười), bỏ dòng trống cuối', () => {
    const defs = collectDefinitions(body);
    expect(defs.map((d) => [d.start, d.end])).toEqual([
      [6, 10],
      [11, 12],
      [12, 14],
    ]);
    expect(defs[0]!.text).toBe(
      '[^1]: Chú thích một\n    đoạn thụt thuộc chú thích.\n\n    Đoạn thứ hai của chú thích.',
    );
    expect(defs[2]!.text).toBe('[^dai]: Dòng đầu\ndòng nối lười.');
  });

  it('bỏ qua định nghĩa trong khối code; tiêu đề link ở dòng sau đi kèm', () => {
    const defs = collectDefinitions(
      ['```', '[x]: https://a.b', '[^y]: không', '```', '[z]: https://c.d', '  "Tiêu đề"'].join(
        '\n',
      ),
    );
    expect(defs.map((d) => d.text)).toEqual(['[z]: https://c.d\n  "Tiêu đề"']);
  });

  it('chép định nghĩa ở tờ khác vào cuối từng tờ; định nghĩa đã có trong tờ thì không chép lại', () => {
    const pages = withDefinitions(body, splitPages(body));
    expect(pages).toHaveLength(2);
    expect(pages[0]!.source).toContain('[^1]: Chú thích một');
    expect(pages[0]!.source).toContain('[ref]: https://example.com');
    expect(pages[0]!.source.startsWith('Trang 1 có chú thích[^1]')).toBe(true);
    // Tờ 2 đã có sẵn mọi định nghĩa: giữ nguyên.
    expect(pages[1]!.source).toBe(splitPages(body)[1]!.source);
  });

  it('không có định nghĩa: giữ nguyên; tờ cuối kết thúc trong code bỏ ngỏ thì không chép', () => {
    expect(
      withDefinitions('A\n<!-- pagebreak -->\nB', splitPages('A\n<!-- pagebreak -->\nB')),
    ).toEqual(splitPages('A\n<!-- pagebreak -->\nB'));
    const open = '[r]: https://x.y\n<!-- pagebreak -->\nB\n```\ncode không đóng';
    const pages = withDefinitions(open, splitPages(open));
    expect(pages[1]!.source).not.toContain('[r]:');
  });

  it('tiền tố id chú thích theo tờ: tờ 1 giữ nguyên, đổi một lần', () => {
    expect(sheetIdPrefix(1)).toBeNull();
    const prefix = sheetIdPrefix(2)!;
    expect(namespaceId('user-content-fn-1', prefix)).toBe('user-content-p2-fn-1');
    expect(namespaceId(namespaceId('user-content-fn-1', prefix), prefix)).toBe(
      'user-content-p2-fn-1',
    );
    expect(namespaceId('h-vi-du', prefix)).toBe('h-vi-du');
  });
});
