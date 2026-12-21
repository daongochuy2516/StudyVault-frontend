import { describe, expect, it } from 'vitest';
import {
  buildQueue,
  extractBlocks,
  MAX_CHUNK,
  pickVoice,
  queueStartFor,
  rangeFor,
  splitSentences,
} from './speech';

function dom(html: string): HTMLElement {
  const root = document.createElement('div');
  root.innerHTML = html;
  document.body.append(root);
  return root;
}

function voice(lang: string, localService = false, name = lang): SpeechSynthesisVoice {
  return { lang, localService, name, default: false, voiceURI: name } as SpeechSynthesisVoice;
}

describe('extractBlocks', () => {
  it('mỗi đoạn / mục danh sách / heading một khối, nhớ heading đang đứng', () => {
    const root = dom(
      '<p>Mở đầu.</p><h2 id="h-cau-1">Câu 1<a data-heading-anchor href="#h-cau-1">#</a></h2>' +
        '<p>Triết học <strong>là</strong> gì?</p><ul><li>Một</li><li>Hai</li></ul>' +
        '<h3 id="h-y">Ý</h3><p>Cuối.</p>',
    );
    const blocks = extractBlocks(root);
    expect(blocks.map((b) => [b.text.trim(), b.heading])).toEqual([
      ['Mở đầu.', null],
      ['Câu 1', 'cau-1'],
      ['Triết học là gì?', 'cau-1'],
      ['Một', 'cau-1'],
      ['Hai', 'cau-1'],
      ['Ý', 'y'],
      ['Cuối.', 'y'],
    ]);
    expect(blocks[2]?.element.tagName).toBe('P');
  });

  it('bỏ khối code, nút, aria-hidden, sơ đồ; giữ code inline; ảnh đọc alt', () => {
    const root = dom(
      '<p>Chạy <code>npm ci</code> trước.</p>' +
        '<div data-code-block=""><pre><code>rm -rf /</code></pre><button>Copy</button></div>' +
        '<pre>khối code trần</pre>' +
        '<p>Xem hình <img alt="sơ đồ khối" src="x.png"> bên dưới<span aria-hidden="true">✓</span>.</p>' +
        '<svg><text>trong svg</text></svg><p><button>Nút</button>Hết</p>',
    );
    const texts = extractBlocks(root).map((b) => b.text.replace(/\s+/g, ' ').trim());
    expect(texts).toEqual(['Chạy npm ci trước.', 'Xem hình sơ đồ khối bên dưới.', 'Hết']);
  });

  it('bỏ câu hỏi :::quiz nhúng (đáp án, giải thích)', () => {
    const root = dom(
      '<p>Đầu.</p><section data-quiz-embed="question"><p>Câu hỏi?</p><p>Giải thích.</p></section>' +
        '<p>Cuối.</p>',
    );
    expect(extractBlocks(root).map((b) => b.text.trim())).toEqual(['Đầu.', 'Cuối.']);
  });

  it('công thức: đọc aria-label nếu có, không thì bỏ', () => {
    const root = dom(
      '<p>Ta có <span class="katex" aria-label="x bình phương">x²<span class="katex-mathml">x^2</span></span> nhé.</p>' +
        '<p>Và <span class="katex"><span class="katex-html">y</span></span> thôi.</p>' +
        '<div class="katex-display"><span class="katex">E=mc^2</span></div>',
    );
    const texts = extractBlocks(root).map((b) => b.text.replace(/\s+/g, ' ').trim());
    expect(texts).toEqual(['Ta có x bình phương nhé.', 'Và thôi.']);
  });

  it('<details> đóng chỉ đọc summary; mở thì đọc cả; khối không có chữ bị bỏ', () => {
    const root = dom(
      '<details><summary>Gợi ý</summary><p>Bí mật</p></details>' +
        '<details open><summary>Đáp án</summary><p>Là A</p></details><p>  ---  </p>',
    );
    expect(extractBlocks(root).map((b) => b.text.trim())).toEqual(['Gợi ý', 'Đáp án', 'Là A']);
  });

  it('bảng: mỗi ô một khối', () => {
    const root = dom('<table><tr><th>Tên</th><td>Giá trị</td></tr></table>');
    expect(extractBlocks(root).map((b) => b.text)).toEqual(['Tên', 'Giá trị']);
  });
});

describe('splitSentences', () => {
  const parts = (text: string, max?: number) =>
    splitSentences(text, max).map(([a, b]) => text.slice(a, b));

  it('cắt ở . ! ? … (kể cả có ngoặc / nháy đóng), bỏ khoảng trắng thừa', () => {
    expect(parts('  Một câu. Hai câu! Ba “câu?” Bốn… năm')).toEqual([
      'Một câu.',
      'Hai câu!',
      'Ba “câu?”',
      'Bốn…',
      'năm',
    ]);
  });

  it('không cắt số thập phân / dấu chấm không có khoảng trắng sau', () => {
    expect(parts('Số pi là 3.14 nhé. Hết')).toEqual(['Số pi là 3.14 nhé.', 'Hết']);
  });

  it('câu quá dài cắt tiếp ở dấu phẩy, không có thì ở khoảng trắng', () => {
    const long = `${'chữ '.repeat(30)}, ${'tiếp '.repeat(30)}.`;
    const out = parts(long, 100);
    expect(out.length).toBeGreaterThan(1);
    for (const p of out) expect(p.length).toBeLessThanOrEqual(100);
    expect(out.join(' ').replace(/\s+/g, ' ')).toBe(long.trim().replace(/\s+/g, ' '));
    const noSpace = 'a'.repeat(250);
    expect(parts(noSpace, 100).map((p) => p.length)).toEqual([100, 100, 50]);
  });

  it('đoạn chỉ có dấu câu / khoảng trắng bị bỏ', () => {
    expect(parts('... !!! ')).toEqual([]);
    expect(MAX_CHUNK).toBeGreaterThan(100);
  });
});

describe('hàng đợi đọc', () => {
  const root = dom(
    '<p>Mở. Đầu.</p><h2 id="h-a">A</h2><p>Một. Hai.</p><h2 id="h-b">B</h2><p>Ba.</p>',
  );
  const blocks = extractBlocks(root);
  const queue = buildQueue(blocks);

  it('mọi câu của mọi khối, theo thứ tự, chữ đã gộp khoảng trắng', () => {
    expect(queue.map((c) => c.text)).toEqual(['Mở.', 'Đầu.', 'A', 'Một.', 'Hai.', 'B', 'Ba.']);
  });

  it('đọc từ heading đang xem (chính dòng heading); không có / lạ thì từ đầu', () => {
    expect(queueStartFor(queue, blocks, 'b')).toBe(5);
    expect(queueStartFor(queue, blocks, 'a')).toBe(2);
    expect(queueStartFor(queue, blocks, null)).toBe(0);
    expect(queueStartFor(queue, blocks, 'khong-co')).toBe(0);
  });

  it('rangeFor trả Range đúng chữ của câu (qua nhiều nút chữ)', () => {
    const r = dom('<p>Xin <em>chào bạn</em>. Tạm biệt.</p>');
    const [block] = extractBlocks(r);
    const [first, second] = splitSentences(block!.text);
    expect(rangeFor(block!, first![0], first![1])!.toString()).toBe('Xin chào bạn.');
    expect(rangeFor(block!, second![0], second![1])!.toString()).toBe('Tạm biệt.');
  });

  it('rangeFor: khối chỉ có chữ ảo (alt ảnh) thì null', () => {
    const r = dom('<p><img alt="Hình minh hoạ"></p>');
    const [block] = extractBlocks(r);
    expect(block!.text.trim()).toBe('Hình minh hoạ');
    expect(rangeFor(block!, 0, block!.text.length)).toBeNull();
  });
});

describe('pickVoice', () => {
  it('ưu tiên vi-VN cục bộ, rồi vi-VN, rồi vi-*; không có thì null', () => {
    const remote = voice('vi-VN', false, 'remote');
    const local = voice('vi-VN', true, 'local');
    expect(pickVoice([voice('en-US'), remote, local])).toBe(local);
    expect(pickVoice([voice('en-US'), remote])).toBe(remote);
    const vi = voice('vi_VN', false, 'underscore');
    expect(pickVoice([voice('en-US'), vi])).toBe(vi);
    const viOnly = voice('vi', false, 'vi');
    expect(pickVoice([viOnly])).toBe(viOnly);
    expect(pickVoice([voice('en-US'), voice('fr-FR')])).toBeNull();
    expect(pickVoice([])).toBeNull();
  });
});
