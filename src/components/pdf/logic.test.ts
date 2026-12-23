import { describe, expect, it } from 'vitest';
import {
  buildPageText,
  findMatches,
  itemPartRect,
  matchParts,
  MAX_MATCHES,
  toViewportRect,
} from './search';
import { computeLayout, currentIndex, indexAt, scrollTopFor, visibleRange } from './virtual';
import {
  anchoredScroll,
  clampZoom,
  MAX_ZOOM,
  MIN_ZOOM,
  outputScale,
  pinchZoom,
  resolveZoom,
  zoomIn,
  zoomOut,
  zoomPercent,
} from './zoom';

describe('virtual: bố cục và cửa sổ trang', () => {
  const layout = computeLayout([100, 200, 100, 100], 10, 5);

  it('tops, total', () => {
    expect(layout.tops).toEqual([5, 115, 325, 435]);
    expect(layout.total).toBe(540);
  });

  it('indexAt tìm nhị phân', () => {
    expect(indexAt(layout, 0)).toBe(0);
    expect(indexAt(layout, 114)).toBe(0);
    expect(indexAt(layout, 115)).toBe(1);
    expect(indexAt(layout, 10_000)).toBe(3);
  });

  it('visibleRange nới overscan, kẹp biên', () => {
    expect(visibleRange(layout, 0, 100, 0)).toEqual({ first: 0, last: 0 });
    expect(visibleRange(layout, 120, 250, 0)).toEqual({ first: 1, last: 2 });
    expect(visibleRange(layout, 120, 250, 1)).toEqual({ first: 0, last: 3 });
    expect(visibleRange(computeLayout([], 10, 5), 0, 100)).toEqual({ first: 0, last: -1 });
  });

  it('visibleRange với 1000 trang chỉ trả vài trang', () => {
    const big = computeLayout(
      Array.from({ length: 1000 }, () => 1100),
      12,
      12,
    );
    const r = visibleRange(big, 500 * 1112, 800, 1);
    expect(r.last - r.first).toBeLessThanOrEqual(3);
    expect(r.first).toBe(498);
  });

  it('currentIndex dùng điểm 1/3 khung nhìn, cuối tài liệu là trang cuối', () => {
    expect(currentIndex(layout, 0, 300)).toBe(0);
    expect(currentIndex(layout, 50, 300)).toBe(1);
    expect(currentIndex(layout, 240, 300)).toBe(3);
  });

  it('scrollTopFor', () => {
    expect(scrollTopFor(layout, 2, 0, 5)).toBe(320);
    expect(scrollTopFor(layout, 99)).toBe(435);
    expect(scrollTopFor(layout, -1)).toBe(5);
  });
});

describe('zoom', () => {
  it('bậc zoom lên / xuống, kẹp biên', () => {
    expect(zoomIn(1)).toBe(1.1);
    expect(zoomIn(1.05)).toBe(1.1);
    expect(zoomOut(1)).toBe(0.9);
    expect(zoomOut(1.05)).toBe(1);
    expect(zoomIn(MAX_ZOOM)).toBe(MAX_ZOOM);
    expect(zoomOut(MIN_ZOOM)).toBe(MIN_ZOOM);
    expect(clampZoom(100)).toBe(MAX_ZOOM);
    expect(clampZoom(Number.NaN)).toBe(1);
  });

  it('vừa bề rộng / vừa trang', () => {
    const page = { width: 800, height: 1100 };
    expect(resolveZoom('fit-width', page, { width: 424, height: 600 }, 12)).toBeCloseTo(0.5);
    expect(resolveZoom('fit-page', page, { width: 824, height: 574 }, 12)).toBeCloseTo(0.5);
    expect(resolveZoom(1.5, page, { width: 0, height: 0 }, 12)).toBe(1.5);
    expect(resolveZoom('fit-width', page, { width: 0, height: 0 }, 12)).toBe(1);
    // 'auto': như vừa chiều ngang tới khi quá AUTO_MAX_ZOOM.
    expect(resolveZoom('auto', page, { width: 424, height: 600 }, 12)).toBeCloseTo(0.5);
    expect(resolveZoom('auto', page, { width: 4000, height: 600 }, 12)).toBe(1.5);
  });

  it('chụm hai ngón và giữ điểm neo', () => {
    expect(pinchZoom(1, 100, 200)).toBe(2);
    expect(pinchZoom(1, 100, 1)).toBe(MIN_ZOOM);
    expect(pinchZoom(1, 0, 50)).toBe(1);
    // Điểm ở 100px trong khung, đã cuộn 300: sau khi gấp đôi, điểm đó nằm ở 800 → cuộn 700.
    expect(anchoredScroll(300, 100, 2)).toBe(700);
    expect(anchoredScroll(0, 100, 0.5)).toBe(0);
  });

  it('outputScale hạ độ nét khi canvas quá lớn', () => {
    expect(outputScale(800, 1000, 2)).toBe(2);
    expect(outputScale(4000, 5000, 3)).toBeLessThan(1);
    expect(outputScale(100, 100, Number.NaN)).toBe(1);
  });

  it('zoomPercent', () => {
    expect(zoomPercent(1.254)).toBe(125);
  });
});

describe('search: chỉ mục chữ', () => {
  const items = [
    { str: 'Vòng lặp ', transform: [12, 0, 0, 12, 100, 700], width: 60, height: 12 },
    { str: 'for', transform: [12, 0, 0, 12, 160, 700], width: 20, height: 12, hasEOL: true },
    { str: 'Tính tổng', transform: [12, 0, 0, 12, 100, 680], width: 60, height: 12 },
    {},
  ];
  const page = buildPageText(items);

  it('ghép chữ, thêm dấu cách ở cuối dòng', () => {
    expect(page.text).toBe('Vòng lặp for Tính tổng');
    expect(page.spans.map((s) => s.item)).toEqual([0, 1, 2]);
  });

  it('tìm không dấu, đếm qua nhiều trang', () => {
    const matches = findMatches(
      [page, undefined, buildPageText([{ str: 'tinh tong lan 2' }])],
      'TINH TONG',
    );
    expect(matches).toEqual([
      { page: 0, start: 13, end: 22 },
      { page: 2, start: 0, end: 9 },
    ]);
    expect(findMatches([page], '   ')).toEqual([]);
  });

  it('chỗ khớp vắt qua hai mục', () => {
    const [m] = findMatches([page], 'lặp for');
    expect(m).toBeDefined();
    expect(matchParts(page, m!)).toEqual([
      { item: 0, from: 5, to: 9 },
      { item: 1, from: 0, to: 3 },
    ]);
  });

  it('giới hạn số chỗ khớp', () => {
    const many = buildPageText([{ str: 'a '.repeat(MAX_MATCHES + 10) }]);
    expect(findMatches([many], 'a')).toHaveLength(MAX_MATCHES);
  });

  it('khung tô sáng: toạ độ PDF → px CSS', () => {
    const rect = itemPartRect(items[1]!, 0, 3);
    expect(rect).toEqual([160, 697, 180, 711.4]);
    // Viewport zoom 1, trang cao 792pt: y lật ngược.
    const css = toViewportRect([1, 0, 0, -1, 0, 792], rect!);
    expect(css.left).toBe(160);
    expect(css.width).toBe(20);
    expect(css.top).toBeCloseTo(80.6);
    expect(css.height).toBeCloseTo(14.4);
    expect(itemPartRect({ str: 'x' }, 0, 1)).toBeNull();
  });
});
