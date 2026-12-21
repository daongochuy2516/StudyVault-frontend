import { describe, expect, it } from 'vitest';
import {
  buildTextIndex,
  findMatches,
  foldQuery,
  foldText,
  matchRanges,
  MAX_MATCHES,
  stepMatch,
} from './find';

describe('foldText / foldQuery', () => {
  it('bỏ dấu, chữ thường, đ → d, giữ ánh xạ về vị trí gốc', () => {
    const f = foldText('Đường Đi');
    expect(f.text).toBe('duong di');
    expect(f.map).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  });

  it('dấu tổ hợp rời (NFD) biến mất, ánh xạ trỏ đúng ký tự gốc', () => {
    const nfd = 'Tie\u0302\u0301ng'; // "Tiếng" dạng tách dấu
    const f = foldText(nfd);
    expect(f.text).toBe('tieng');
    expect(f.map).toEqual([0, 1, 2, 5, 6]);
  });

  it('gộp khoảng trắng / xuống dòng', () => {
    expect(foldText('a \n\t b').text).toBe('a b');
    expect(foldQuery('  Xin   CHÀO ')).toBe('xin chao');
  });
});

describe('findMatches', () => {
  it('không phân biệt dấu / hoa, trả vị trí trong chuỗi gốc', () => {
    const text = 'Triết học Mác. TRIET HOC là gì? triết   học!';
    const m = findMatches(text, 'triet hoc');
    expect(m.map((x) => text.slice(x.start, x.end))).toEqual([
      'Triết học',
      'TRIET HOC',
      'triết   học',
    ]);
  });

  it('câu tìm rỗng → không có kết quả; giới hạn số kết quả', () => {
    expect(findMatches('abc', '   ')).toEqual([]);
    expect(findMatches('a'.repeat(5000), 'a')).toHaveLength(MAX_MATCHES);
    expect(findMatches('aaaa', 'aa')).toEqual([
      { start: 0, end: 2 },
      { start: 2, end: 4 },
    ]);
  });
});

describe('stepMatch', () => {
  it('vòng lại hai đầu', () => {
    expect(stepMatch(-1, 3, 1)).toBe(0);
    expect(stepMatch(-1, 3, -1)).toBe(2);
    expect(stepMatch(2, 3, 1)).toBe(0);
    expect(stepMatch(0, 3, -1)).toBe(2);
    expect(stepMatch(0, 0, 1)).toBe(-1);
  });
});

describe('buildTextIndex / matchRanges', () => {
  it('kết quả vắt qua nhiều text node (chữ đậm) vẫn dựng được Range', () => {
    const root = document.createElement('div');
    root.innerHTML = '<p>Định <strong>lý Py</strong>tago và <em>định lý</em> Ta-lét</p>';
    const index = buildTextIndex(root);
    expect(index.text).toBe('Định lý Pytago và định lý Ta-lét');
    const ranges = matchRanges(index, findMatches(index.text, 'dinh ly'));
    expect(ranges.map((r) => r.toString())).toEqual(['Định lý', 'định lý']);
    const py = matchRanges(index, findMatches(index.text, 'pytago'));
    expect(py[0]?.toString()).toBe('Pytago');
    expect(py[0]?.startContainer.parentElement?.tagName).toBe('STRONG');
  });

  it('bỏ chữ ẩn: MathML của KaTeX, neo heading, sr-only, nút', () => {
    const root = document.createElement('div');
    root.innerHTML =
      '<h2>Mục A<a data-heading-anchor="">#</a></h2>' +
      '<span class="katex"><span class="katex-mathml">x^2</span><span>x²</span></span>' +
      '<span class="sr-only">mở tab mới</span><button>Copy</button>';
    expect(buildTextIndex(root).text).toBe('Mục Ax²');
  });

  it('bỏ câu hỏi :::quiz nhúng (chữ đổi khi trả lời, có giải thích)', () => {
    const root = document.createElement('div');
    root.innerHTML =
      '<p>Trước</p><section data-quiz-embed="question"><p>Vật chất là gì?</p>' +
      '<p>Giải thích: duy vật</p></section><div data-quiz-embed="group"><p>Câu khác</p></div><p>Sau</p>';
    expect(buildTextIndex(root).text).toBe('TrướcSau');
  });
});
