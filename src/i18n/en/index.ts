// Từ điển tiếng Anh (W15, D-49). Chỉ được tải bằng import() động (src/i18n/locale.ts) để nằm ở
// chunk riêng: KHÔNG import tĩnh file này từ code chạy trong app (test thì được).
import type * as viPartsModule from '../vi/parts';
import type { TranslationKey } from '../vi';
import * as parts from './parts';

type ViParts = typeof viPartsModule;
type Parts = typeof parts;
type UnionToIntersection<U> = (U extends unknown ? (x: U) => void : never) extends (
  x: infer I,
) => void
  ? I
  : never;

// Từ điển đầy đủ: EnDictionary là Record<TranslationKey, string>, thiếu part/khoá nào là tsc hỏng
// ngay dòng `export const en` bên dưới, và parity.test.ts bắt buộc mọi part của vi có bản en.
// Thêm part mới ở vi/parts.ts = viết thêm en/<part>.ts và một dòng trong en/parts.ts.
export const EN_COMPLETE = true;

export type EnDictionary = Record<TranslationKey, string>;

// Mỗi part trong en/parts.ts phải trùng tên một part của vi và đúng bộ khoá của nó (file part đã
// tự kiểm bằng `satisfies`; đây chặn trường hợp export nhầm tên trong barrel).
type MismatchedParts = {
  [K in keyof Parts]: K extends keyof ViParts
    ? [keyof Parts[K]] extends [keyof ViParts[K]]
      ? [keyof ViParts[K]] extends [keyof Parts[K]]
        ? never
        : K
      : K
    : K;
}[keyof Parts];
const partsMatchVi: [MismatchedParts] extends [never] ? true : MismatchedParts = true;
void partsMatchVi;

/** Khoá vi chưa có bản dịch (part chưa đăng ký). Luôn là never (kiểm bên dưới). */
export type MissingEnKeys = Exclude<TranslationKey, keyof UnionToIntersection<Parts[keyof Parts]>>;

const noMissingKeys: [MissingEnKeys] extends [never] ? true : MissingEnKeys = true;
void noMissingKeys;

export const enParts: Readonly<Parts> = parts;

export const en: EnDictionary = Object.assign({}, ...Object.values(parts)) as UnionToIntersection<
  Parts[keyof Parts]
>;
