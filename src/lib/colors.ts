import type { TranslationKey } from '../i18n/vi';

/** Bảng màu nhấn cố định của không gian (cột spaces.accent, 09-ui-ux §5). */
export const PALETTE = [
  'indigo',
  'emerald',
  'rose',
  'amber',
  'sky',
  'violet',
  'teal',
  'orange',
] as const;

export type Accent = (typeof PALETTE)[number];

export const DEFAULT_ACCENT: Accent = 'indigo';

export interface AccentClasses {
  /** Nền đặc (chấm màu, dải bìa). Không kèm màu chữ: chữ trắng không đọc được trên amber. */
  solid: string;
  /** Nền nhạt trong suốt: tự hợp với cả nền sáng và tối nhờ độ mờ. */
  soft: string;
  /** Chữ / icon nhấn. Đủ 3:1 trên nền cả hai theme, dùng cho icon, chữ đậm; thân bài dùng text-text. */
  text: string;
  ring: string;
  /** Nền chuyển màu cho bìa không có ảnh. */
  gradient: string;
}

// Viết nguyên chuỗi từng màu vì Tailwind chỉ sinh class nó đọc thấy trong mã nguồn,
// ghép kiểu `bg-${x}-500` sẽ ra class không tồn tại. Không dùng dark: nên chọn sắc giữa
// (500/600) có độ sáng nằm trong khoảng đạt 3:1 trên cả nền trắng lẫn nền tối của theme.
const CLASSES: Record<Accent, AccentClasses> = {
  indigo: {
    solid: 'bg-indigo-500',
    soft: 'bg-indigo-500/15',
    text: 'text-indigo-500',
    ring: 'ring-indigo-500',
    gradient: 'bg-linear-to-br from-indigo-500 to-violet-500',
  },
  emerald: {
    solid: 'bg-emerald-500',
    soft: 'bg-emerald-500/15',
    text: 'text-emerald-600',
    ring: 'ring-emerald-500',
    gradient: 'bg-linear-to-br from-emerald-500 to-teal-600',
  },
  rose: {
    solid: 'bg-rose-500',
    soft: 'bg-rose-500/15',
    text: 'text-rose-500',
    ring: 'ring-rose-500',
    gradient: 'bg-linear-to-br from-rose-500 to-pink-600',
  },
  amber: {
    solid: 'bg-amber-500',
    soft: 'bg-amber-500/15',
    text: 'text-amber-600',
    ring: 'ring-amber-500',
    gradient: 'bg-linear-to-br from-amber-400 to-orange-500',
  },
  sky: {
    solid: 'bg-sky-500',
    soft: 'bg-sky-500/15',
    text: 'text-sky-600',
    ring: 'ring-sky-500',
    gradient: 'bg-linear-to-br from-sky-400 to-blue-600',
  },
  violet: {
    solid: 'bg-violet-500',
    soft: 'bg-violet-500/15',
    text: 'text-violet-500',
    ring: 'ring-violet-500',
    gradient: 'bg-linear-to-br from-violet-500 to-fuchsia-600',
  },
  teal: {
    solid: 'bg-teal-500',
    soft: 'bg-teal-500/15',
    text: 'text-teal-600',
    ring: 'ring-teal-500',
    gradient: 'bg-linear-to-br from-teal-500 to-cyan-600',
  },
  orange: {
    solid: 'bg-orange-500',
    soft: 'bg-orange-500/15',
    text: 'text-orange-600',
    ring: 'ring-orange-500',
    gradient: 'bg-linear-to-br from-orange-500 to-red-500',
  },
};

const LABEL_KEYS: Record<Accent, TranslationKey> = {
  indigo: 'color.indigo',
  emerald: 'color.emerald',
  rose: 'color.rose',
  amber: 'color.amber',
  sky: 'color.sky',
  violet: 'color.violet',
  teal: 'color.teal',
  orange: 'color.orange',
};

/** Cột accent trong DB là text: kiểm trước khi tin. */
export function isAccent(value: unknown): value is Accent {
  return typeof value === 'string' && (PALETTE as readonly string[]).includes(value);
}

/** Giá trị lạ hoặc rỗng (dữ liệu cũ, sửa tay) rơi về màu mặc định thay vì vỡ giao diện. */
export function toAccent(value: unknown): Accent {
  return isAccent(value) ? value : DEFAULT_ACCENT;
}

export function accentClasses(a: Accent | null | undefined): AccentClasses {
  return CLASSES[toAccent(a)];
}

export function accentLabelKey(a: Accent | null | undefined): TranslationKey {
  return LABEL_KEYS[toAccent(a)];
}
