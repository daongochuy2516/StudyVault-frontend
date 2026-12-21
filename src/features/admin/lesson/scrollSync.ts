// Cuộn đồng bộ ô soạn → khung xem trước (P4-04). Mốc là các heading: dòng của heading trong thân bài
// (listHeadings) ↔ vị trí phần tử `#h-<slug>` trong khung xem trước; giữa hai mốc thì nội suy tuyến
// tính. Không có heading thì thành cuộn theo tỉ lệ.

export interface ScrollAnchor {
  /** Dòng trong thân bài (từ 0, có thể lẻ). */
  line: number;
  /** Vị trí (px) trong nội dung khung xem trước. */
  top: number;
}

/**
 * Dòng đang ở mép trên ô soạn, ước theo tỉ lệ cuộn (ô soạn tự xuống dòng nên mỗi dòng nguồn cao khác
 * nhau; lấy chiều cao trung bình).
 */
export function topLineOf(scrollTop: number, scrollHeight: number, totalLines: number): number {
  if (scrollHeight <= 0 || totalLines <= 0) return 0;
  return Math.max(0, Math.min(totalLines, (scrollTop / scrollHeight) * totalLines));
}

/**
 * scrollTop của khung xem trước cho dòng `line`. `anchors` theo thứ tự dòng tăng dần; tự thêm mốc
 * đầu (0 → 0) và cuối (totalLines → contentHeight). Kết quả kẹp trong [0, maxScroll].
 */
export function previewScrollFor(
  line: number,
  totalLines: number,
  anchors: readonly ScrollAnchor[],
  contentHeight: number,
  maxScroll: number,
): number {
  const points: ScrollAnchor[] = [{ line: 0, top: 0 }];
  for (const a of anchors) {
    const last = points[points.length - 1]!;
    // Bỏ mốc lùi (heading ẩn trong khối details đóng có top 0…) để hàm luôn đơn điệu.
    if (a.line <= last.line || a.top < last.top) continue;
    points.push(a);
  }
  const end = {
    line: Math.max(totalLines, points[points.length - 1]!.line + 1),
    top: contentHeight,
  };
  if (end.top >= points[points.length - 1]!.top) points.push(end);
  let target = points[points.length - 1]!.top;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    if (line <= b.line) {
      const span = b.line - a.line;
      const f = span > 0 ? (line - a.line) / span : 0;
      target = a.top + f * (b.top - a.top);
      break;
    }
  }
  return Math.max(0, Math.min(maxScroll, target));
}
