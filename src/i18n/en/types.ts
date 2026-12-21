// Kiểu cho các file en/<part>.ts (W15). Mỗi file viết:
//   export const common = { … } satisfies EnPart<typeof vi>;   // vi = import type { common as vi } from '../vi/common'
// `satisfies` với object literal báo lỗi khi thiếu khoá lẫn khi thừa khoá, nên sai lệch hỏng tsc ngay ở file đó.
export type EnPart<V> = { readonly [K in keyof V]: string };

/**
 * Khoá được phép giữ nguyên chuỗi tiếng Việt (tên riêng, mã như SVQF). File part có thể export thêm
 * `export const identical: SameAsVi<typeof vi> = ['app.name'];` — parity.test.ts đọc mảng này.
 */
export type SameAsVi<V> = readonly (keyof V)[];
