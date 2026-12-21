// Mô tả không gian viết bằng Markdown; thẻ ở trang chủ chỉ cần 2 dòng chữ thường nên bỏ cú pháp
// thay vì render cả Markdown (nhẹ hơn, và không có link lồng trong thẻ vốn đã là link).
export function markdownToPlainText(md: string | null | undefined): string {
  if (!md) return '';
  return md
    .replace(/```[\s\S]*?```/g, ' ') // khối code
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1') // ảnh → chữ thay thế
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1') // link → chữ của link
    .replace(/<[^>]+>/g, ' ') // thẻ HTML thô
    .replace(/^\s{0,3}(#{1,6}|>+|[-*+]|\d+[.)])\s+/gm, '') // tiêu đề, trích dẫn, gạch đầu dòng
    .replace(/^\s*([-*_]\s*){3,}$/gm, ' ') // đường kẻ ngang
    .replace(/[*_~`]+/g, '') // nhấn mạnh, code inline
    .replace(/\s+/g, ' ')
    .trim();
}
