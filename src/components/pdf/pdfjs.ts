import { getDocument, GlobalWorkerOptions, version } from 'pdfjs-dist';
// Worker là file riêng trong /assets (cùng origin): CSP worker-src 'self' cho phép, không blob:.
// oxlint-disable-next-line import/default -- Vite `?url` trả chuỗi URL làm default export
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { PdfDocumentLike, PdfErrorKind, PdfLoader } from './types';

/*
  Chunk lười của pdf.js (P4-12). Chỉ tải khi trang có trình xem PDF.

  - pdf.js 6 không còn dùng eval / new Function (bỏ cả tuỳ chọn isEvalSupported), nên chạy được
    dưới CSP script-src 'self' của app.
  - useWasm: false — WebAssembly cần 'wasm-unsafe-eval' trong CSP; thay vào đó pdf.js dùng bản
    JS dự phòng (jbig2/openjpeg_nowasm_fallback.js) cho ảnh quét JBIG2/JPEG 2000.
  - CMap, font chuẩn và bản dự phòng JS được plugin `pdfjsAssets` (vite.config.ts) chép vào
    /pdfjs/<phiên bản>/ cùng origin; tên thư mục có phiên bản nên cache vĩnh viễn được.
  - URL file là signed URL qua Worker stvfiles (hỗ trợ Range + CORS expose Content-Range), nên
    PDF lớn tải dần theo khúc, không phải đợi cả file.
*/

GlobalWorkerOptions.workerSrc = workerUrl;

function assetBase(kind: string): string {
  return new URL(`/pdfjs/${version}/${kind}/`, window.location.origin).href;
}

export function errorKind(error: unknown): PdfErrorKind {
  const name = error instanceof Error ? error.name : '';
  if (name === 'PasswordException') return 'password';
  if (name === 'InvalidPDFException') return 'invalid';
  if (name === 'ResponseException' || name === 'UnexpectedResponseException') return 'network';
  return 'unknown';
}

export const loadPdf: PdfLoader = (src, options) => {
  const task = getDocument({
    url: src,
    withCredentials: false,
    useWasm: false,
    wasmUrl: assetBase('wasm'),
    cMapUrl: assetBase('cmaps'),
    cMapPacked: true,
    standardFontDataUrl: assetBase('standard_fonts'),
    enableXfa: false,
    // Khúc 256 KB: ít request hơn mặc định 64 KB khi lướt PDF 30+ MB trên mạng di động.
    rangeChunkSize: 262_144,
  });
  if (options?.onProgress) {
    const report = options.onProgress;
    task.onProgress = ({ loaded, total }: { loaded: number; total: number }) =>
      report(loaded, total);
  }
  return {
    promise: task.promise as unknown as Promise<PdfDocumentLike>,
    destroy: () => void task.destroy(),
  };
};
