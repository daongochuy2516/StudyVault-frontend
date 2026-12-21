import { describe, expect, it } from 'vitest';
import { INK_LIMITS, inkStrokeSchema, inkTextBytes } from '../../../api/annotations';
import {
  buildInkStroke,
  distanceToSegment,
  pointInRects,
  polylinePoints,
  selectionRects,
  simplifyStroke,
  strokeHit,
  type Point,
} from './geometry';

describe('simplifyStroke (Ramer–Douglas–Peucker)', () => {
  it('bỏ điểm gần như thẳng hàng, giữ góc và hai đầu', () => {
    const line: Point[] = [
      [0, 0],
      [1, 0.1],
      [2, -0.1],
      [3, 0],
      [3, 3],
    ];
    expect(simplifyStroke(line, 0.5)).toEqual([
      [0, 0],
      [3, 0],
      [3, 3],
    ]);
  });

  it('epsilon 0 giữ mọi điểm lệch; ≤ 2 điểm giữ nguyên', () => {
    const zig: Point[] = [
      [0, 0],
      [1, 1],
      [2, 0],
    ];
    expect(simplifyStroke(zig, 0)).toEqual(zig);
    expect(simplifyStroke([[5, 5]], 1)).toEqual([[5, 5]]);
  });

  it('nét rất dài không tràn ngăn xếp', () => {
    const pts: Point[] = Array.from({ length: 100_000 }, (_, i) => [i, Math.sin(i / 50) * 20]);
    const out = simplifyStroke(pts, 0.5);
    expect(out.length).toBeGreaterThan(10);
    expect(out.length).toBeLessThan(pts.length);
    expect(out[0]).toEqual(pts[0]);
    expect(out[out.length - 1]).toEqual(pts[pts.length - 1]);
  });

  it('distanceToSegment: chiếu vào đoạn, ngoài đoạn thì tới đầu gần nhất', () => {
    expect(distanceToSegment([1, 1], [0, 0], [2, 0])).toBeCloseTo(1);
    expect(distanceToSegment([3, 0], [0, 0], [2, 0])).toBeCloseTo(1);
    expect(distanceToSegment([1, 1], [0, 0], [0, 0])).toBeCloseTo(Math.SQRT2);
  });
});

describe('buildInkStroke', () => {
  it('chuẩn hoá 0..1 theo khung trang, làm tròn 4 chữ số, kẹp ngoài trang, hợp schema', () => {
    const ink = buildInkStroke(
      [
        [0, 0],
        [400, 300],
        [900, 1200],
      ],
      800,
      1000,
      2.5,
    );
    expect(ink).not.toBeNull();
    expect(ink!.points).toEqual([
      [0, 0],
      [0.5, 0.3],
      [1, 1],
    ]);
    expect(ink!.width).toBeCloseTo(2.5 / 800, 4);
    expect(inkStrokeSchema.safeParse(ink).success).toBe(true);
  });

  it('một chấm (một điểm) vẫn là nét hợp lệ; khung 0 hay không có điểm → null', () => {
    expect(buildInkStroke([[10, 10]], 100, 100, 2)?.points).toEqual([[0.1, 0.1]]);
    expect(buildInkStroke([], 100, 100, 2)).toBeNull();
    expect(buildInkStroke([[1, 1]], 0, 100, 2)).toBeNull();
  });

  it('nét quá chi tiết: tăng epsilon tới khi ≤ 64 KB (cỡ ink::text của Postgres)', () => {
    // Nét ngoằn ngoèo dày đặc: không rút gọn thì vượt xa 64 KB.
    const pts: Point[] = Array.from({ length: 30_000 }, (_, i) => [
      (i % 1000) + Math.random(),
      Math.floor(i / 1000) * 30 + (i % 2) * 7,
    ]);
    const ink = buildInkStroke(pts, 1000, 1000, 2);
    expect(ink).not.toBeNull();
    expect(inkTextBytes(ink)).toBeLessThanOrEqual(INK_LIMITS.bytes);
    expect(ink!.points.length).toBeLessThanOrEqual(INK_LIMITS.maxPoints);
  });

  it('inkTextBytes đếm như jsonb::text (thêm dấu cách sau "," và ":")', () => {
    const ink = { v: 1, width: 0.003, points: [[0.1, 0.2]] };
    // select '{"v":1,"width":0.003,"points":[[0.1,0.2]]}'::jsonb::text (khoá bị xếp lại, cỡ như nhau)
    expect(inkTextBytes(ink)).toBe('{"v": 1, "width": 0.003, "points": [[0.1, 0.2]]}'.length);
  });
});

describe('strokeHit (cục tẩy)', () => {
  const ink = {
    v: 1 as const,
    width: 0.004,
    points: [
      [0.1, 0.1],
      [0.9, 0.1],
    ] as [number, number][],
  };
  it('trúng khi gần đường nét trong phạm vi dung sai, trượt khi xa', () => {
    expect(strokeHit(ink, [500, 105], 1000, 1000, 8)).toBe(true);
    expect(strokeHit(ink, [500, 140], 1000, 1000, 8)).toBe(false);
    expect(strokeHit({ ...ink, points: [[0.5, 0.5]] }, [503, 503], 1000, 1000, 8)).toBe(true);
  });
});

describe('selectionRects', () => {
  const page = { left: 100, top: 50, width: 800, height: 1000 };

  it('gộp khung cùng dòng, tách dòng khác, chuẩn hoá theo trang', () => {
    const rects = selectionRects(
      [
        { left: 180, top: 150, width: 100, height: 20 },
        { left: 282, top: 151, width: 50, height: 19 },
        { left: 180, top: 180, width: 300, height: 20 },
      ],
      page,
    );
    expect(rects).toHaveLength(2);
    expect(rects[0]![0]).toBeCloseTo(0.1);
    expect(rects[0]![1]).toBeCloseTo(0.1);
    expect(rects[0]![2]).toBeCloseTo(152 / 800, 3);
    expect(rects[1]![1]).toBeCloseTo(0.13);
  });

  it('bỏ khung ngoài trang / quá nhỏ, cắt theo mép, tối đa 50 khung', () => {
    expect(selectionRects([{ left: 0, top: 0, width: 50, height: 20 }], page)).toEqual([]);
    expect(selectionRects([{ left: 200, top: 200, width: 0.5, height: 20 }], page)).toEqual([]);
    const cut = selectionRects([{ left: 850, top: 100, width: 200, height: 20 }], page);
    expect(cut[0]![0] + cut[0]![2]).toBeLessThanOrEqual(1);
    const many = Array.from({ length: 80 }, (_, i) => ({
      left: 150,
      top: 60 + i * 12,
      width: 100,
      height: 10,
    }));
    expect(selectionRects(many, page)).toHaveLength(50);
    expect(selectionRects(many, { ...page, width: 0 })).toEqual([]);
  });

  it('pointInRects / polylinePoints', () => {
    expect(pointInRects([[0.1, 0.1, 0.2, 0.05]], 0.15, 0.12)).toBe(true);
    expect(pointInRects([[0.1, 0.1, 0.2, 0.05]], 0.5, 0.12)).toBe(false);
    expect(pointInRects(undefined, 0, 0)).toBe(false);
    expect(polylinePoints({ v: 1, width: 0.003, points: [[0.1, 0.2]] })).toBe('0.1,0.2 0.1,0.2');
  });
});
