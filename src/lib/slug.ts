/*
  Id của heading trong trình đọc bài học (neo #muc, mục lục).

  - Slug (phần sau tiền tố) do src/formats/svlf.ts tính — NGUỒN DUY NHẤT: `listHeadings` lúc
    hiển thị và `computeToc` lúc lưu dùng cùng một slugger, nên link mục lục `toc` đã lưu luôn
    khớp id trong bài. Trình hiển thị (components/markdown/rehype.ts) lấy slug theo số dòng của
    heading, không tự tính lại theo cách khác.
  - Tiền tố cố định `h-`: id không có tiền tố trở thành thuộc tính cùng tên trên `window`
    (named access), heading "# Turnstile" sẽ che `window.turnstile` (DOM clobbering). Mọi chỗ
    dựng link tới heading (neo, mục lục) đi qua `headingId()`.
*/

export const HEADING_ID_PREFIX = 'h-';

/** Id phần tử (và phần sau '#') của heading có slug `slug` (slug lấy từ `toc` / `listHeadings`). */
export function headingId(slug: string): string {
  return HEADING_ID_PREFIX + slug;
}
