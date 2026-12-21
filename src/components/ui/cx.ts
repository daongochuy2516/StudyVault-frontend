/**
 * Nối class, bỏ giá trị rỗng. Chỉ nối các chuỗi đã viết nguyên văn: Tailwind quét mã nguồn tìm
 * class nên không được ghép tên class lúc chạy (luật 09-ui-ux §5).
 */
export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}
