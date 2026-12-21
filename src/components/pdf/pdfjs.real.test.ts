// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { destToPageIndex } from './outline';
import { findMatches } from './search';
import { readPageText } from './textIndex';
import { makePdf } from './testing/makePdf';
import type { PdfDocumentLike } from './types';

/*
  Chạy pdf.js thật (bản legacy cho Node) trên PDF sinh ra trong test: kiểm phần đọc chữ, tìm
  không dấu, mục lục → số trang. Phần vẽ canvas không chạy được trong Node/jsdom, đã có test
  component với tài liệu giả (PdfViewer.test.tsx).
*/

async function open(
  data: Uint8Array,
): Promise<{ doc: PdfDocumentLike; destroy: () => Promise<void> }> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const task = pdfjs.getDocument({
    data,
    useWorkerFetch: false,
    isOffscreenCanvasSupported: false,
    verbosity: 0,
  });
  const doc = (await task.promise) as unknown as PdfDocumentLike;
  return { doc, destroy: () => task.destroy() };
}

describe('pdf.js thật với PDF mẫu', () => {
  const data = makePdf(
    [
      { lines: ['Chuong 1. Mo dau', 'StudyVault doc PDF'] },
      { lines: ['Chuong 2. Luu do', 'Vong lap for tinh tong'], width: 400, height: 300 },
      { lines: ['Chuong 3. Ket luan'] },
    ],
    [
      { title: 'Mo dau', page: 0 },
      { title: 'Luu do', page: 1 },
      { title: 'Ket luan', page: 2 },
    ],
  );

  it('file mẫu chỉ vài trăm byte mỗi trang', () => {
    expect(data.byteLength).toBeLessThan(3000);
  });

  it('đếm trang, cỡ trang, chữ, tìm, mục lục', async () => {
    const { doc, destroy } = await open(data.slice());
    try {
      expect(doc.numPages).toBe(3);
      const p2 = await doc.getPage(2);
      const vp = p2.getViewport({ scale: 1 });
      expect([vp.width, vp.height]).toEqual([400, 300]);

      const texts = [];
      for (let i = 1; i <= doc.numPages; i++) texts.push(await readPageText(await doc.getPage(i)));
      expect(texts[0]?.pageText.text).toContain('StudyVault doc PDF');

      // Tìm không dấu và không phân biệt hoa thường: "lưu đồ" khớp "Luu do".
      const matches = findMatches(
        texts.map((t) => t.pageText),
        'lưu đồ',
      );
      expect(matches.map((m) => m.page)).toEqual([1]);
      expect(
        findMatches(
          texts.map((t) => t.pageText),
          'chuong',
        ),
      ).toHaveLength(3);

      const outline = await doc.getOutline();
      expect(outline?.map((o) => o.title)).toEqual(['Mo dau', 'Luu do', 'Ket luan']);
      const pages = await Promise.all((outline ?? []).map((o) => destToPageIndex(doc, o.dest)));
      expect(pages).toEqual([0, 1, 2]);
    } finally {
      await destroy();
    }
  });
});
