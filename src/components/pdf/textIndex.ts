import { buildPageText, type PageText, type TextItemLike } from './search';
import type { PdfPageLike } from './types';

/** Chữ của một trang đã lập chỉ mục: chuỗi ghép + các mục gốc (để tính khung tô sáng). */
export interface TextEntry {
  pageText: PageText;
  items: TextItemLike[];
}

function isTextItem(item: TextItemLike | object): item is TextItemLike {
  return typeof (item as TextItemLike).str === 'string';
}

export async function readPageText(page: PdfPageLike): Promise<TextEntry> {
  const content = await page.getTextContent();
  // Bỏ mục "marked content" (không có str) nhưng giữ đúng chỉ số để khớp với spans.
  const items = content.items.map((item) => (isTextItem(item) ? item : { str: '' }));
  return { pageText: buildPageText(items), items };
}
