import type { PdfDocumentLike, PdfOutlineNode } from './types';

/** Đích của một mục lục → chỉ số trang (từ 0), hoặc null nếu không xác định được. */
export async function destToPageIndex(
  doc: PdfDocumentLike,
  dest: PdfOutlineNode['dest'],
): Promise<number | null> {
  try {
    const explicit = typeof dest === 'string' ? await doc.getDestination(dest) : dest;
    if (!Array.isArray(explicit) || explicit.length === 0) return null;
    const ref: unknown = explicit[0];
    let index: number | null = null;
    if (Number.isInteger(ref)) index = ref as number;
    else if (ref && typeof ref === 'object') index = await doc.getPageIndex(ref as never);
    if (index === null || index < 0 || index >= doc.numPages) return null;
    return index;
  } catch {
    return null;
  }
}

/** URL ngoài trong mục lục PDF chỉ nhận http(s). */
export function safeOutlineUrl(url: string | null | undefined): string | undefined {
  if (!url) return undefined;
  return /^https?:\/\//i.test(url.trim()) ? url.trim() : undefined;
}
