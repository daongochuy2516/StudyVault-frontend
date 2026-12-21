// Từ điển tiếng Việt. Là nguồn của TranslationKey: thêm khoá vào file của tính năng trong
// src/i18n/vi/ (hoặc common.ts); file mới đăng ký bằng một dòng trong src/i18n/vi/parts.ts.
// Khoá trùng giữa các file là lỗi (t.test.ts bắt).
import * as parts from './vi/parts';

type Parts = typeof parts;
type UnionToIntersection<U> = (U extends unknown ? (x: U) => void : never) extends (
  x: infer I,
) => void
  ? I
  : never;

export const viParts: Readonly<Parts> = parts;

export const vi = Object.assign({}, ...Object.values(parts)) as UnionToIntersection<
  Parts[keyof Parts]
>;

export type TranslationKey = keyof typeof vi;
