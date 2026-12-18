/** Bỏ dấu tiếng Việt (cả đ/Đ), dùng cho tìm kiếm không dấu và slug. */
export function removeDiacritics(input: string): string {
  return input.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');
}

/** Chuẩn hoá để so khớp: bỏ dấu, chữ thường, gộp khoảng trắng. */
export function normalizeForSearch(input: string): string {
  return removeDiacritics(input).toLowerCase().replace(/\s+/g, ' ').trim();
}

/** "Triết học Mác – Lênin (K1)" → "triet-hoc-mac-lenin-k1". */
export function slugify(input: string, maxLength = 80): string {
  return removeDiacritics(input)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, maxLength)
    .replace(/-+$/g, '');
}
