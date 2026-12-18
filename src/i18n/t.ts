import { vi, type TranslationKey } from './vi';

export type TranslationParams = Record<string, string | number>;

/** Lấy chuỗi theo khoá; `{ten}` trong chuỗi được thay bằng params.ten. */
export function t(key: TranslationKey, params?: TranslationParams): string {
  const template: string = vi[key];
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in params ? String(params[name]) : match,
  );
}
