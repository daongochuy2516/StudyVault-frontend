/*
  Ảo hoá danh sách trang (P4-12): chỉ dựng canvas cho trang gần khung nhìn, các trang khác là
  khung giữ chỗ đúng kích thước. Hàm thuần, đơn vị là px CSS của vùng cuộn.
*/

export interface Layout {
  /** Toạ độ đỉnh của từng trang trong vùng cuộn. */
  tops: number[];
  heights: number[];
  /** Tổng chiều cao nội dung (gồm lề trên/dưới). */
  total: number;
}

/** Xếp các khối theo chiều dọc: lề `padding` trên/dưới, khoảng `gap` giữa hai khối. */
export function computeLayout(heights: readonly number[], gap: number, padding: number): Layout {
  const tops: number[] = [];
  let y = padding;
  for (let i = 0; i < heights.length; i++) {
    if (i > 0) y += gap;
    tops.push(y);
    y += Math.max(0, heights[i] ?? 0);
  }
  return { tops, heights: heights.map((h) => Math.max(0, h)), total: y + padding };
}

/** Chỉ số khối cuối cùng có đỉnh ≤ y (tìm nhị phân). Trước khối đầu thì 0. */
export function indexAt(layout: Layout, y: number): number {
  const { tops } = layout;
  if (tops.length === 0) return 0;
  let lo = 0;
  let hi = tops.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if ((tops[mid] ?? 0) <= y) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

export interface Range {
  first: number;
  last: number;
}

/**
 * Các khối giao với [scrollTop, scrollTop + viewport], nới thêm `overscan` khối mỗi bên.
 * Danh sách rỗng trả { first: 0, last: -1 }.
 */
export function visibleRange(
  layout: Layout,
  scrollTop: number,
  viewportHeight: number,
  overscan = 1,
): Range {
  const count = layout.tops.length;
  if (count === 0) return { first: 0, last: -1 };
  const first = indexAt(layout, scrollTop);
  // Khối `first` có thể đã cuộn qua hết (đang ở khoảng trống giữa hai trang): vẫn tính, vô hại.
  const last = indexAt(layout, scrollTop + Math.max(0, viewportHeight));
  return {
    first: Math.max(0, first - overscan),
    last: Math.min(count - 1, last + overscan),
  };
}

/**
 * Trang "đang đọc": trang chứa điểm ở 1/3 trên của khung nhìn (giống trình xem PDF quen thuộc:
 * trang mới chiếm phần lớn nửa trên thì đổi số). Cuộn tới cuối thì là trang cuối.
 */
export function currentIndex(layout: Layout, scrollTop: number, viewportHeight: number): number {
  const count = layout.tops.length;
  if (count === 0) return 0;
  if (viewportHeight > 0 && scrollTop + viewportHeight >= layout.total - 1) return count - 1;
  return indexAt(layout, scrollTop + viewportHeight / 3);
}

/** scrollTop để đỉnh khối `index` (cộng `offset` px bên trong khối) nằm ở mép trên. */
export function scrollTopFor(layout: Layout, index: number, offset = 0, padding = 0): number {
  const top = layout.tops[Math.max(0, Math.min(index, layout.tops.length - 1))] ?? 0;
  return Math.max(0, top - padding + offset);
}
