// Ngôn ngữ giao diện (W15, D-49): 'vi' (mặc định, từ điển nạp sẵn) hoặc 'en' (chunk riêng, tải
// khi cần). Trạng thái ở cấp module để t() — hàm thường, gọi ở mọi nơi — đọc được; React theo dõi
// qua subscribeLocale (useLocale.ts) và LanguageProvider dựng lại cây khi đổi.
import type { TranslationKey } from './vi';

export type Locale = 'vi' | 'en';
export type Dictionary = Partial<Record<TranslationKey, string>>;

export const LOCALES: readonly Locale[] = ['vi', 'en'];
export const LOCALE_STORAGE_KEY = 'sv.lang';

// Thẻ BCP 47 cho Intl (lib/format.ts). en-GB: ngày/tháng/năm và 24 giờ như bản tiếng Việt.
const INTL_LOCALE: Record<Locale, string> = { vi: 'vi-VN', en: 'en-GB' };

function isLocale(value: unknown): value is Locale {
  return value === 'vi' || value === 'en';
}

const hasWindow = typeof window !== 'undefined';

/** Lựa chọn đã lưu ('sv.lang'); chưa chọn bao giờ / giá trị lạ / storage bị chặn → null. */
export function readStoredLocale(): Locale | null {
  if (!hasWindow) return null;
  try {
    const value = window.localStorage.getItem(LOCALE_STORAGE_KEY);
    return isLocale(value) ? value : null;
  } catch {
    return null;
  }
}

function writeStoredLocale(locale: Locale): void {
  if (!hasWindow) return;
  try {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, locale);
  } catch {
    // Chế độ riêng tư chặn storage: vẫn đổi được trong phiên này.
  }
}

/**
 * Gợi ý cho lần đầu vào (chưa lưu lựa chọn) từ ngôn ngữ trình duyệt: có tiếng Việt ở bất kỳ vị trí
 * nào → vi; ngôn ngữ ưu tiên nhất là tiếng Anh → en; còn lại → vi. Gợi ý không được lưu lại.
 */
export function hintFromLanguages(languages: readonly string[]): Locale {
  const tags = languages.map((l) => l.toLowerCase());
  if (tags.some((l) => l === 'vi' || l.startsWith('vi-'))) return 'vi';
  const first = tags[0] ?? '';
  return first === 'en' || first.startsWith('en-') ? 'en' : 'vi';
}

function browserLanguages(): string[] {
  if (typeof navigator === 'undefined') return [];
  if (navigator.languages?.length) return [...navigator.languages];
  return navigator.language ? [navigator.language] : [];
}

/** Ngôn ngữ lúc mở trang: lựa chọn đã lưu, không có thì gợi ý từ trình duyệt. */
export function detectLocale(): Locale {
  return readStoredLocale() ?? hintFromLanguages(browserLanguages());
}

// ---- Trạng thái ----

let preferred: Locale = hasWindow ? detectLocale() : 'vi';
// Ngôn ngữ đang hiển thị thật sự: chỉ thành 'en' khi chunk tiếng Anh đã tải xong.
let active: Locale = 'vi';
let enDictionary: Dictionary | null = null;
let enLoading: Promise<Dictionary> | null = null;
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

function applyActive(next: Locale): void {
  // Không bao giờ hiển thị 'en' khi chưa có từ điển (lang/Intl tiếng Anh mà chữ tiếng Việt).
  if (active === next || (next === 'en' && !enDictionary)) return;
  active = next;
  if (typeof document !== 'undefined') document.documentElement.lang = next;
  emit();
}

/** Ngôn ngữ đang hiển thị (t() và Intl theo nó). */
export function getLocale(): Locale {
  return active;
}

/** Ngôn ngữ người dùng đã chọn; khác getLocale() trong lúc chunk tiếng Anh còn đang tải. */
export function getPreferredLocale(): Locale {
  return preferred;
}

/** Thẻ locale cho Intl.* theo ngôn ngữ đang hiển thị. */
export function getIntlLocale(): string {
  return INTL_LOCALE[active];
}

/** Từ điển của ngôn ngữ đang hiển thị; null = tiếng Việt (t() đọc thẳng vi). */
export function activeDictionary(): Dictionary | null {
  return active === 'en' ? enDictionary : null;
}

export function subscribeLocale(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Chunk tiếng Anh đang tải (nút chọn hiện trạng thái chờ). */
export function isEnLoading(): boolean {
  return enLoading !== null && enDictionary === null;
}

// Bản build bọc import() bằng preload helper của Vite: khi lib/offline/chunkReload.ts nhận lỗi
// (preventDefault trên vite:preloadError) helper nuốt lỗi và trả undefined thay vì ném. Kiểm mod
// sau await để trường hợp đó vẫn là lỗi.
async function importEn(): Promise<Dictionary> {
  const mod = (await import('./en')) as { en?: Dictionary } | undefined;
  if (!mod?.en) throw new Error('en dictionary chunk unavailable');
  return mod.en;
}

/** Tải chunk tiếng Anh (một lần; lỗi thì lần gọi sau thử lại). */
export function loadEnDictionary(): Promise<Dictionary> {
  if (enDictionary) return Promise.resolve(enDictionary);
  if (!enLoading) {
    enLoading = importEn().then(
      (dict) => {
        enDictionary = dict;
        emit();
        return dict;
      },
      (error: unknown) => {
        enLoading = null;
        emit();
        throw error;
      },
    );
    emit();
  }
  return enLoading;
}

/**
 * Đổi ngôn ngữ và lưu lựa chọn. Tiếng Anh: giao diện giữ tiếng Việt tới khi chunk tải xong rồi mới
 * đổi. Tải lỗi → quay về ngôn ngữ đang hiển thị và ném lỗi để nơi gọi báo cho người dùng (trừ khi
 * người dùng đã chọn lại ngôn ngữ khác trong lúc chờ: khi đó lỗi không còn liên quan).
 */
export async function setLocale(next: Locale): Promise<void> {
  preferred = next;
  writeStoredLocale(next);
  emit();
  if (next === 'vi') {
    applyActive('vi');
    return;
  }
  try {
    await loadEnDictionary();
  } catch (error) {
    if (preferred !== next) return;
    preferred = active;
    writeStoredLocale(active);
    emit();
    throw error;
  }
  // Người dùng có thể đã bấm lại tiếng Việt trong lúc chờ.
  if (preferred === 'en') applyActive('en');
}

// Mở trang với lựa chọn tiếng Anh: bắt đầu tải chunk ngay khi module chạy (song song với React),
// LanguageProvider chờ tối đa một chút để khỏi nháy tiếng Việt. Lỗi → ở lại tiếng Việt, giữ lựa chọn
// (nút "Tiếng Việt" vẫn bấm được để lưu lại vi). Quá hạn chờ (abandonBootLocale) → phiên này ở tiếng
// Việt, chunk tới muộn KHÔNG tự đổi (tránh dựng lại cây giữa chừng làm mất chữ đang gõ).
let bootSettled = preferred === 'vi';
let bootAbandoned = false;
const boot: Promise<void> = bootSettled
  ? Promise.resolve()
  : loadEnDictionary().then(
      () => {
        bootSettled = true;
        if (!bootAbandoned && preferred === 'en') applyActive('en');
      },
      () => {
        bootSettled = true;
      },
    );

/** LanguageProvider hết thời gian chờ chunk lúc mở trang: hiển thị tiếng Việt cho cả phiên này. */
export function abandonBootLocale(): void {
  if (bootSettled) return;
  bootAbandoned = true;
  bootSettled = true;
}

/** Đã xong bước nạp ngôn ngữ lúc mở trang (thành công hay lỗi). */
export function isLocaleReady(): boolean {
  return bootSettled;
}

export function whenLocaleReady(): Promise<void> {
  return boot;
}

/**
 * Trang đang có thay đổi chưa lưu? Hỏi chính các handler `beforeunload` sẵn có (trang soạn thảo gọi
 * preventDefault khi còn thay đổi) bằng một sự kiện giả, để đổi ngôn ngữ — dựng lại cây con — không
 * lặng lẽ vượt qua các chốt chặn đó. Tác dụng phụ có chủ ý: handler "flush" (LessonEditor ghi bản
 * nháp vào localStorage) cũng chạy, nên bản nháp còn đó sau khi dựng lại.
 */
export function hasUnsavedChanges(): boolean {
  if (typeof window === 'undefined') return false;
  const event = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
}
