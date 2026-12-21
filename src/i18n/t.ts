import { activeDictionary, getIntlLocale } from './locale';
import { vi, type TranslationKey } from './vi';

export type TranslationParams = Record<string, string | number>;

// `{ten}` = tham số; `{ten|dạng số ít|dạng số nhiều}` = chọn dạng theo số đếm (tiếng Anh), `#` trong
// dạng được thay bằng giá trị. Tiếng Việt không có số nhiều nên vi chỉ dùng `{ten}`.
const PLACEHOLDER = /\{(\w+)(?:\|([^{}|]*)\|([^{}|]*))?\}/g;

const pluralRules = new Map<string, Intl.PluralRules>();

function pluralCategory(value: string | number): Intl.LDMLPluralRule {
  const locale = getIntlLocale();
  let rules = pluralRules.get(locale);
  if (!rules) {
    rules = new Intl.PluralRules(locale);
    pluralRules.set(locale, rules);
  }
  // Tham số có thể đã được định dạng ("1,149" / "1.149"): chỉ cần biết có phải đúng 1 hay không.
  const n = typeof value === 'number' ? value : Number(String(value).replace(/[^\d.-]/g, ''));
  return Number.isFinite(n) ? rules.select(n) : 'other';
}

/**
 * Lấy chuỗi theo khoá ở ngôn ngữ đang hiển thị (src/i18n/locale.ts); `{ten}` trong chuỗi được thay
 * bằng params.ten. Chưa tải xong bản tiếng Anh hoặc khoá chưa dịch → dùng chuỗi tiếng Việt.
 */
export function t(key: TranslationKey, params?: TranslationParams): string {
  const template: string = activeDictionary()?.[key] || vi[key];
  if (!params) return template;
  return template.replace(
    PLACEHOLDER,
    (match, name: string, one: string | undefined, other: string | undefined) => {
      if (!(name in params)) return match;
      const value = params[name] as string | number;
      if (one === undefined || other === undefined) return String(value);
      const form = pluralCategory(value) === 'one' ? one : other;
      return form.replace(/#/g, String(value));
    },
  );
}
