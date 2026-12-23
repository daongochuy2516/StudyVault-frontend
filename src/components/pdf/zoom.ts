/*
  Phép tính phóng to (P4-12, P4-13). "100%" = kích thước thật của trang (1pt PDF = 4/3 px CSS,
  như pdf.js viewer). Chế độ vừa khung tính lại mỗi khi khung đổi cỡ.
*/

export const PDF_TO_CSS = 96 / 72;
export const MIN_ZOOM = 0.25;
export const MAX_ZOOM = 5;
export const ZOOM_STEPS = [
  0.25, 0.33, 0.5, 0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4, 5,
] as const;

/** 'auto': vừa chiều ngang nhưng không quá AUTO_MAX_ZOOM (khung rộng cả màn hình thì chữ quá to). */
export type ZoomMode = 'auto' | 'fit-width' | 'fit-page' | number;

export const AUTO_MAX_ZOOM = 1.5;

export function clampZoom(zoom: number): number {
  if (!Number.isFinite(zoom)) return 1;
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));
}

const EPS = 0.001;

/** Mức kế tiếp lớn hơn trong ZOOM_STEPS (đang ở giữa hai mức thì lên mức trên gần nhất). */
export function zoomIn(zoom: number): number {
  return ZOOM_STEPS.find((step) => step > zoom + EPS) ?? MAX_ZOOM;
}

export function zoomOut(zoom: number): number {
  for (let i = ZOOM_STEPS.length - 1; i >= 0; i--) {
    const step = ZOOM_STEPS[i] ?? MIN_ZOOM;
    if (step < zoom - EPS) return step;
  }
  return MIN_ZOOM;
}

export interface Size {
  width: number;
  height: number;
}

/**
 * Mức zoom thực ứng với chế độ. `page` là cỡ trang ở zoom 1 (px CSS), `container` là phần
 * nhìn thấy của vùng cuộn, `padding` là lề mỗi bên.
 */
export function resolveZoom(mode: ZoomMode, page: Size, container: Size, padding: number): number {
  if (typeof mode === 'number') return clampZoom(mode);
  if (page.width <= 0 || page.height <= 0 || container.width <= 0) return 1;
  const byWidth = (container.width - 2 * padding) / page.width;
  if (mode === 'auto') return clampZoom(Math.min(byWidth, AUTO_MAX_ZOOM));
  if (mode === 'fit-width' || container.height <= 0) return clampZoom(byWidth);
  const byHeight = (container.height - 2 * padding) / page.height;
  return clampZoom(Math.min(byWidth, byHeight));
}

/** Zoom mới khi chụm hai ngón: tỉ lệ khoảng cách hai ngón so với lúc bắt đầu. */
export function pinchZoom(startZoom: number, startDistance: number, distance: number): number {
  if (startDistance <= 0) return clampZoom(startZoom);
  return clampZoom(startZoom * (distance / startDistance));
}

/**
 * Giữ điểm dưới ngón tay / con trỏ đứng yên khi đổi zoom: `focal` là khoảng cách từ mép khung
 * tới điểm đó, `ratio` = zoom mới / zoom cũ. Áp dụng riêng cho từng trục.
 */
export function anchoredScroll(scroll: number, focal: number, ratio: number): number {
  return Math.max(0, (scroll + focal) * ratio - focal);
}

/** Phần trăm hiển thị trên thanh công cụ. */
export function zoomPercent(zoom: number): number {
  return Math.round(zoom * 100);
}

/** Giới hạn điểm ảnh một canvas (iOS Safari từ chối canvas quá ~16,7 triệu điểm ảnh). */
export const MAX_CANVAS_PIXELS = 8_388_608;

/**
 * Hệ số điểm ảnh của canvas: theo devicePixelRatio cho nét, nhưng hạ xuống nếu canvas vượt
 * `maxPixels` (zoom lớn trên điện thoại dpr 3).
 */
export function outputScale(
  width: number,
  height: number,
  dpr: number,
  maxPixels = MAX_CANVAS_PIXELS,
): number {
  const ratio = Number.isFinite(dpr) && dpr > 0 ? dpr : 1;
  const area = width * height;
  if (area <= 0) return ratio;
  return Math.max(0.25, Math.min(ratio, Math.sqrt(maxPixels / area)));
}
