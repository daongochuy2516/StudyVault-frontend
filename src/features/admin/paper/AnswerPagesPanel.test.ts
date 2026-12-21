import { describe, expect, it } from 'vitest';
import { answerPagesLeft } from './AnswerPagesPanel';
import type { PaperPdf } from './paperPdf';

const file = new File(['%PDF'], 'de.pdf', { type: 'application/pdf' });
const pdf = (removed: number[]): PaperPdf => ({
  original: file,
  originalPages: 6,
  file,
  url: '',
  pages: 6 - removed.length,
  removed,
});

describe('answerPagesLeft', () => {
  it('trang đã bỏ không còn tính', () => {
    expect(answerPagesLeft([5, 6], pdf([5]))).toEqual([6]);
    expect(answerPagesLeft([5, 6], pdf([5, 6]))).toEqual([]);
  });

  it('trang ngoài file gốc (AI báo nhầm) không khoá bước Lưu', () => {
    expect(answerPagesLeft([6, 9], pdf([6]))).toEqual([]);
    expect(answerPagesLeft([0, 9], pdf([]))).toEqual([]);
  });
});
