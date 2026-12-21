import {
  ANNOTATION_LIMITS,
  INK_LIMITS,
  inkTextBytes,
  type InkStroke,
} from '../../../api/annotations';

/*
  Hình học của tô sáng / nét vẽ trên trang PDF (P6-14). Mọi toạ độ lưu chuẩn hoá 0..1 theo khung
  trang (x theo bề rộng, y theo chiều cao) để đổi zoom / đổi máy vẫn đúng chỗ.
*/

export type Point = readonly [number, number];

/** Làm tròn 4 chữ số (≈ 0,1 px trên trang rộng 1000 px): đủ mịn, JSON gọn. */
export function round4(n: number): number {
  return Math.round(n * 10_000) / 10_000;
}

function clamp01(n: number): number {
  return n < 0 ? 0 : n > 1 ? 1 : n;
}

/** Khoảng cách từ p tới đoạn thẳng ab. */
export function distanceToSegment(p: Point, a: Point, b: Point): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return Math.hypot(p[0] - a[0], p[1] - a[1]);
  let t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

/**
 * Ramer–Douglas–Peucker: bỏ điểm lệch khỏi đường nối ≤ epsilon (cùng đơn vị với điểm). Giữ điểm
 * đầu và cuối. Lặp bằng ngăn xếp (nét rất dài không tràn đệ quy).
 */
export function simplifyStroke(points: readonly Point[], epsilon: number): Point[] {
  if (points.length <= 2) return points.slice();
  const keep = new Uint8Array(points.length);
  keep[0] = 1;
  keep[points.length - 1] = 1;
  const stack: [number, number][] = [[0, points.length - 1]];
  while (stack.length > 0) {
    const [first, last] = stack.pop() as [number, number];
    const a = points[first] as Point;
    const b = points[last] as Point;
    let maxD = -1;
    let index = -1;
    for (let i = first + 1; i < last; i++) {
      const d = distanceToSegment(points[i] as Point, a, b);
      if (d > maxD) {
        maxD = d;
        index = i;
      }
    }
    if (index > 0 && maxD > epsilon) {
      keep[index] = 1;
      stack.push([first, index], [index, last]);
    }
  }
  return points.filter((_, i) => keep[i] === 1);
}

/**
 * Nét vẽ (px trong khung trang `width` × `height`) → InkStroke chuẩn hoá ≤ INK_LIMITS.bytes:
 * rút gọn RDP từ `epsilonPx`, vượt cỡ thì tăng dần epsilon. null khi nét rỗng hoặc khung trang 0.
 */
export function buildInkStroke(
  pointsPx: readonly Point[],
  width: number,
  height: number,
  strokePx: number,
  epsilonPx = 0.8,
): InkStroke | null {
  if (pointsPx.length === 0 || width <= 0 || height <= 0) return null;
  const strokeWidth = Math.min(
    INK_LIMITS.maxWidth,
    Math.max(INK_LIMITS.minWidth, round4(strokePx / width)),
  );
  let eps = epsilonPx;
  for (let attempt = 0; attempt < 12; attempt++) {
    const simple = simplifyStroke(pointsPx, eps);
    const pts: [number, number][] = [];
    for (const [x, y] of simple) {
      const p: [number, number] = [round4(clamp01(x / width)), round4(clamp01(y / height))];
      const last = pts[pts.length - 1];
      if (!last || last[0] !== p[0] || last[1] !== p[1]) pts.push(p);
    }
    const stroke: InkStroke = { v: 1, width: strokeWidth, points: pts };
    if (pts.length <= INK_LIMITS.maxPoints && inkTextBytes(stroke) <= INK_LIMITS.bytes) {
      return stroke;
    }
    eps *= 2;
  }
  return null;
}

/** Nét vẽ có đi qua điểm `p` (px) trong phạm vi `tolerancePx` không (cục tẩy). */
export function strokeHit(
  stroke: InkStroke,
  p: Point,
  width: number,
  height: number,
  tolerancePx: number,
): boolean {
  const pts = stroke.points;
  const limit = tolerancePx + (stroke.width * width) / 2;
  const toPx = (q: readonly [number, number]): Point => [q[0] * width, q[1] * height];
  if (pts.length === 1) {
    const only = pts[0];
    return only ? Math.hypot(p[0] - only[0] * width, p[1] - only[1] * height) <= limit : false;
  }
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    if (a && b && distanceToSegment(p, toPx(a), toPx(b)) <= limit) return true;
  }
  return false;
}

export interface BoxLike {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** Khung chuẩn hoá [x, y, w, h]. */
export type NormRect = [number, number, number, number];

/**
 * Các khung của một vùng chọn (getClientRects, toạ độ màn hình) → khung chuẩn hoá trong trang
 * `page` (toạ độ màn hình của khung trang): bỏ khung ngoài trang / quá nhỏ, cắt theo mép trang,
 * gộp khung cùng dòng, tối đa ANNOTATION_LIMITS.rects khung.
 */
export function selectionRects(rects: readonly BoxLike[], page: BoxLike): NormRect[] {
  if (page.width <= 0 || page.height <= 0) return [];
  const boxes: { l: number; t: number; r: number; b: number }[] = [];
  for (const rect of rects) {
    const l = Math.max(rect.left, page.left);
    const t = Math.max(rect.top, page.top);
    const r = Math.min(rect.left + rect.width, page.left + page.width);
    const b = Math.min(rect.top + rect.height, page.top + page.height);
    if (r - l < 1 || b - t < 1) continue;
    boxes.push({ l, t, r, b });
  }
  boxes.sort((a, b) => a.t - b.t || a.l - b.l);
  // Gộp khung cùng dòng (chồng dọc ≥ một nửa khung thấp hơn) và chạm / gần nhau theo chiều ngang.
  const merged: { l: number; t: number; r: number; b: number }[] = [];
  for (const box of boxes) {
    const last = merged[merged.length - 1];
    if (last) {
      const overlap = Math.min(last.b, box.b) - Math.max(last.t, box.t);
      const minH = Math.min(last.b - last.t, box.b - box.t);
      const gap = box.l - last.r;
      if (overlap >= minH * 0.5 && gap <= minH && box.r >= last.l - minH) {
        last.l = Math.min(last.l, box.l);
        last.t = Math.min(last.t, box.t);
        last.r = Math.max(last.r, box.r);
        last.b = Math.max(last.b, box.b);
        continue;
      }
    }
    merged.push({ ...box });
  }
  const out: NormRect[] = [];
  for (const m of merged.slice(0, ANNOTATION_LIMITS.rects)) {
    const x = clamp01((m.l - page.left) / page.width);
    const y = clamp01((m.t - page.top) / page.height);
    const w = clamp01((m.r - m.l) / page.width);
    const h = clamp01((m.b - m.t) / page.height);
    out.push([round4(x), round4(y), round4(Math.min(w, 1 - x)), round4(Math.min(h, 1 - y))]);
  }
  return out;
}

/** Điểm chuẩn hoá (x, y) có nằm trong một khung nào không. */
export function pointInRects(
  rects: readonly NormRect[] | undefined,
  x: number,
  y: number,
): boolean {
  return (rects ?? []).some(
    ([rx, ry, rw, rh]) => x >= rx && x <= rx + rw && y >= ry && y <= ry + rh,
  );
}

/** Chuỗi điểm cho thuộc tính `points` của <polyline> (đơn vị 0..1). */
export function polylinePoints(stroke: InkStroke): string {
  const pts = stroke.points.length === 1 ? [stroke.points[0], stroke.points[0]] : stroke.points;
  return pts.map((p) => (p ? `${p[0]},${p[1]}` : '')).join(' ');
}
