import { useCallback, useSyncExternalStore } from 'react';
import { z } from 'zod';

// Tuỳ chỉnh của trình đọc bài học (P4-08): cỡ chữ, độ rộng dòng; P6: hai trang cạnh nhau ở chế độ
// trang A4 (P6-13), tốc độ đọc to (P6-15). Lưu localStorage cho mọi bài, không theo tài khoản (là
// thói quen của máy / màn hình đang dùng, không phải dữ liệu học).

export const READER_PREFS_KEY = 'sv:reader:v1';

export const FONT_SIZES = ['sm', 'md', 'lg', 'xl'] as const;
export type FontSize = (typeof FONT_SIZES)[number];
export const LINE_WIDTHS = ['narrow', 'normal', 'wide'] as const;
export type LineWidth = (typeof LINE_WIDTHS)[number];

export const SPEECH_RATE_VALUES = [0.75, 1, 1.25, 1.5, 2] as const;

export interface ReaderPrefs {
  fontSize: FontSize;
  lineWidth: LineWidth;
  /** Chế độ trang A4, màn ≥ 1280px: hai trang cạnh nhau. */
  spread: boolean;
  /** Tốc độ đọc to (một trong SPEECH_RATE_VALUES). */
  speechRate: number;
}

export const DEFAULT_PREFS: ReaderPrefs = {
  fontSize: 'md',
  lineWidth: 'normal',
  spread: false,
  speechRate: 1,
};

// 16–18px là cỡ chính (09-ui-ux §1); xl cho người cần chữ to. Class viết nguyên chuỗi (Tailwind).
export const FONT_SIZE_CLASS: Record<FontSize, string> = {
  sm: 'text-base',
  md: 'text-[17px]',
  lg: 'text-lg',
  xl: 'text-xl',
};

// Dòng ≤ 72 ký tự ở mức thường (09-ui-ux §1).
export const LINE_WIDTH_CLASS: Record<LineWidth, string> = {
  narrow: 'max-w-[60ch]',
  normal: 'max-w-[72ch]',
  wide: 'max-w-[90ch]',
};

const prefsSchema = z.object({
  fontSize: z.enum(FONT_SIZES).catch(DEFAULT_PREFS.fontSize),
  lineWidth: z.enum(LINE_WIDTHS).catch(DEFAULT_PREFS.lineWidth),
  spread: z.boolean().catch(DEFAULT_PREFS.spread),
  speechRate: z
    .number()
    .refine((v) => (SPEECH_RATE_VALUES as readonly number[]).includes(v))
    .catch(DEFAULT_PREFS.speechRate),
});

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export function readPrefs(): ReaderPrefs {
  try {
    const raw = storage()?.getItem(READER_PREFS_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = prefsSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : DEFAULT_PREFS;
  } catch {
    return DEFAULT_PREFS;
  }
}

// Bản đọc gần nhất (useSyncExternalStore cần cùng object khi không đổi).
let cached: { raw: string | null; prefs: ReaderPrefs } | null = null;
// Không ghi được localStorage (chặn lưu trữ, hết chỗ): giữ trong bộ nhớ tới khi tải lại trang.
let memory: ReaderPrefs | null = null;
const listeners = new Set<() => void>();

function snapshot(): ReaderPrefs {
  if (memory) return memory;
  let raw: string | null = null;
  try {
    raw = storage()?.getItem(READER_PREFS_KEY) ?? null;
  } catch {
    raw = null;
  }
  if (cached && cached.raw === raw) return cached.prefs;
  cached = { raw, prefs: readPrefs() };
  return cached.prefs;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key === READER_PREFS_KEY) listener();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

export function writePrefs(prefs: ReaderPrefs) {
  const store = storage();
  try {
    if (!store) throw new Error('no_storage');
    store.setItem(READER_PREFS_KEY, JSON.stringify(prefs));
    memory = null;
  } catch {
    memory = prefs;
  }
  for (const l of listeners) l();
}

/** Bước kế tiếp trong danh sách (dir = 1 to hơn / rộng hơn), dừng ở hai đầu. */
export function stepValue<T>(list: readonly T[], current: T, dir: 1 | -1): T {
  const i = list.indexOf(current);
  const next = Math.max(0, Math.min(list.length - 1, (i < 0 ? 0 : i) + dir));
  return list[next] ?? current;
}

export function useReaderPrefs(): [ReaderPrefs, (patch: Partial<ReaderPrefs>) => void] {
  const prefs = useSyncExternalStore(subscribe, snapshot, () => DEFAULT_PREFS);
  const update = useCallback((patch: Partial<ReaderPrefs>) => {
    writePrefs({ ...snapshot(), ...patch });
  }, []);
  return [prefs, update];
}
