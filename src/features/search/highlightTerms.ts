import { highlight, type HighlightSegment } from '../../lib/text';

/**
 * Như `highlight` (không dấu, không phân biệt hoa thường) nhưng tô nhiều từ: lần lượt từng từ trên
 * các đoạn chưa tô. Nối các đoạn lại đúng bằng `text`.
 */
export function highlightTerms(text: string, terms: readonly string[]): HighlightSegment[] {
  let segments: HighlightSegment[] = text === '' ? [] : [{ text, match: false }];
  for (const term of terms) {
    if (term.trim() === '') continue;
    segments = segments.flatMap((s) => (s.match ? [s] : highlight(s.text, term)));
  }
  return segments;
}
