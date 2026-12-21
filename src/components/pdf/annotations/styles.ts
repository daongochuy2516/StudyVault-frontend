import type { AnnotationColor } from '../../../api/annotations';

// Bảng màu tô (biến --annot-*, ::highlight, lớp phủ dự phòng, lớp chữ PDF): tệp CSS tĩnh nạp cùng
// chunk của trình đọc, có sẵn trước lần tô đầu tiên.
import './annotations.css';

/** Ô màu (nút chọn màu): class viết nguyên chuỗi để Tailwind thấy. */
export const SWATCH_CLASS: Record<AnnotationColor, string> = {
  yellow: 'bg-(--annot-solid-yellow)',
  green: 'bg-(--annot-solid-green)',
  blue: 'bg-(--annot-solid-blue)',
  pink: 'bg-(--annot-solid-pink)',
  purple: 'bg-(--annot-solid-purple)',
};

/** Khung tô trên trang PDF (nền giấy). */
export const PAPER_CLASS: Record<AnnotationColor, string> = {
  yellow: 'bg-(--annot-paper-yellow)',
  green: 'bg-(--annot-paper-green)',
  blue: 'bg-(--annot-paper-blue)',
  pink: 'bg-(--annot-paper-pink)',
  purple: 'bg-(--annot-paper-purple)',
};

/** Màu nét vẽ (giá trị CSS cho stroke của SVG / canvas). */
export const INK_COLOR: Record<AnnotationColor, string> = {
  yellow: 'var(--annot-ink-yellow)',
  green: 'var(--annot-ink-green)',
  blue: 'var(--annot-ink-blue)',
  pink: 'var(--annot-ink-pink)',
  purple: 'var(--annot-ink-purple)',
};

/** Màu nét vẽ dạng hex cho canvas (canvas không đọc được var()). */
export const INK_HEX: Record<AnnotationColor, string> = {
  yellow: '#ca8a04',
  green: '#16a34a',
  blue: '#2563eb',
  pink: '#db2777',
  purple: '#9333ea',
};
