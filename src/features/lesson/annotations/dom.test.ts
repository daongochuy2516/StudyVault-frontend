import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildTextIndex } from '../find';
import { createAnchorIndex } from './anchoring';
import {
  headingSections,
  pointToOffset,
  rangeToSpan,
  spanToRange,
  clearOverlay,
  isOverlayMutation,
  isOverlayNode,
  paintOverlay,
  textRects,
} from './dom';

function mount(html: string): HTMLElement {
  const root = document.createElement('div');
  root.innerHTML = html;
  document.body.appendChild(root);
  return root;
}

afterEach(() => {
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

/** jsdom không đo chữ: mỗi đoạn text node một khung, rộng 5px mỗi ký tự. Trả hàm gỡ stub. */
function stubClientRects(): { mockRestore: () => void } {
  const proto = Range.prototype;
  const original = Object.getOwnPropertyDescriptor(proto, 'getClientRects');
  Object.defineProperty(proto, 'getClientRects', {
    configurable: true,
    writable: true,
    value(this: Range) {
      const len = this.toString().length;
      return [{ left: 10 + this.startOffset * 5, top: 40, width: len * 5, height: 16 }];
    },
  });
  const restore = () => {
    if (original) Object.defineProperty(proto, 'getClientRects', original);
    else Reflect.deleteProperty(proto, 'getClientRects');
  };
  restores.push(restore);
  return { mockRestore: restore };
}
const restores: (() => void)[] = [];
afterEach(() => {
  for (const r of restores.splice(0)) r();
});

const HTML = [
  '<p>Mở đầu.</p>',
  '<h2 id="h-cau-1"><a data-heading-anchor aria-hidden="true">#</a>Câu 1</h2>',
  '<p>Triết học là <strong>hệ thống</strong> tri thức lý luận.</p>',
  '<h2 id="h-cau-2">Câu 2</h2>',
  '<p>Vật chất có trước<span class="katex-mathml">x^2</span> ý thức có sau.</p>',
].join('');

describe('lớp DOM của tô sáng bài học', () => {
  it('headingSections: mục theo h2[id=h-…], phần trước heading đầu là slug null', () => {
    const root = mount(HTML);
    const index = buildTextIndex(root);
    const sections = headingSections(root, index);
    expect(sections.map((s) => s.slug)).toEqual([null, 'cau-1', 'cau-2']);
    expect(index.text.slice(sections[1]!.start, sections[1]!.end)).toBe(
      'Câu 1Triết học là hệ thống tri thức lý luận.',
    );
    // Neo của heading (#) và MathML ẩn của KaTeX không tính là chữ.
    expect(index.text).not.toContain('#');
    expect(index.text).not.toContain('x^2');
  });

  it('rangeToSpan / spanToRange: vùng chọn vắt qua thẻ <strong> ↔ toạ độ chữ', () => {
    const root = mount(HTML);
    const index = buildTextIndex(root);
    const range = document.createRange();
    const p = root.querySelectorAll('p')[1]!;
    range.setStart(p.firstChild!, 'Triết học là '.length);
    range.setEnd(p.lastChild!, ' tri thức'.length);
    const span = rangeToSpan(index, root, range);
    expect(span && index.text.slice(span.start, span.end)).toBe('hệ thống tri thức');
    const back = spanToRange(index, span!);
    expect(back?.toString()).toBe('hệ thống tri thức');

    const anchor = createAnchorIndex(index.text, headingSections(root, index)).describe(
      span!.start,
      span!.end,
    );
    expect(anchor).toMatchObject({ quote: 'hệ thống tri thức', heading: 'cau-1' });
  });

  it('pointToOffset: điểm ở cấp phần tử / trong vùng không tính chữ → text node kế tiếp', () => {
    const root = mount(HTML);
    const index = buildTextIndex(root);
    const p = root.querySelectorAll('p')[1]!;
    expect(pointToOffset(index, p, 1)).toBe(index.text.indexOf('hệ thống'));
    const math = root.querySelector('.katex-mathml')!.firstChild!;
    expect(pointToOffset(index, math, 1)).toBe(index.text.indexOf(' ý thức'));
    expect(rangeToSpan(index, root, document.createRange())).toBeNull();
  });

  it('paintOverlay: khung màu trong lớp phủ riêng, KHÔNG tách / di chuyển text node của bài', () => {
    const stub = stubClientRects();
    const root = mount(HTML);
    const before = root.innerHTML;
    const index = buildTextIndex(root);
    const nodesBefore = [...index.nodes];
    const start = index.text.indexOf('là hệ');
    const range = spanToRange(index, { start, end: start + 'là hệ thống tri'.length })!;
    // Ba đoạn text node (là | hệ thống | tri), mỗi đoạn một khung; vùng ẩn không tính.
    expect(textRects(range)).toHaveLength(3);
    paintOverlay(root, [{ id: 'a1', color: 'green', hasNote: true, range }]);
    const layer = root.querySelector<HTMLElement>('[data-annot-overlay]')!;
    expect(layer.parentElement).toBe(root);
    expect(layer).toHaveAttribute('aria-hidden', 'true');
    expect(layer.style.pointerEvents).toBe('none');
    const spans = [...layer.querySelectorAll<HTMLElement>('[data-annot="a1"]')];
    expect(spans).toHaveLength(3);
    expect(spans.every((m) => m.dataset.color === 'green')).toBe(true);
    // Chỉ khung cuối của đoạn có ghi chú mang data-note.
    expect(spans.map((m) => m.hasAttribute('data-note'))).toEqual([false, false, true]);
    expect(spans[0]!.style.position).toBe('absolute');
    expect(spans[0]!.style.height).toBe('16px');
    // Text node y nguyên (cùng đối tượng, cùng chữ): React vẫn sở hữu đúng các node của nó.
    const after = buildTextIndex(root);
    expect(after.text).toBe(index.text);
    expect(after.nodes).toEqual(nodesBefore);
    expect(isOverlayNode(spans[0]!)).toBe(true);
    expect(isOverlayNode(root.querySelector('p'))).toBe(false);
    // Vẽ lại thay khung cũ; danh sách rỗng gỡ lớp phủ.
    paintOverlay(root, [{ id: 'a1', color: 'pink', hasNote: false, range }]);
    expect(root.querySelectorAll('[data-annot-overlay]')).toHaveLength(1);
    expect(root.querySelector('[data-annot="a1"]')).toHaveAttribute('data-color', 'pink');
    paintOverlay(root, []);
    expect(root.innerHTML).toBe(before);
    paintOverlay(root, [{ id: 'a1', color: 'pink', hasNote: false, range }]);
    clearOverlay(root);
    expect(root.innerHTML).toBe(before);
    stub.mockRestore();
  });

  it('isOverlayMutation: chỉ bỏ qua thay đổi do chính lớp phủ', async () => {
    stubClientRects();
    const root = mount(HTML);
    const records: MutationRecord[][] = [];
    const observer = new MutationObserver((r) => records.push(r));
    observer.observe(root, { childList: true, subtree: true, characterData: true });
    const index = buildTextIndex(root);
    const range = spanToRange(index, { start: 0, end: 4 })!;
    paintOverlay(root, [{ id: 'x', color: 'yellow', hasNote: false, range }]);
    paintOverlay(root, [{ id: 'x', color: 'blue', hasNote: false, range }]);
    await Promise.resolve();
    expect(records.flat().length).toBeGreaterThan(0);
    expect(records.flat().every(isOverlayMutation)).toBe(true);
    records.length = 0;
    root.querySelector('p')!.textContent = 'Đổi';
    await Promise.resolve();
    expect(records.flat().some((r) => !isOverlayMutation(r))).toBe(true);
    observer.disconnect();
  });
});
