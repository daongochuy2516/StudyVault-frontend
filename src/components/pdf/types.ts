import type { TextItemLike } from './search';

/*
  Phần nhỏ của API pdf.js mà trình xem dùng. Khai báo riêng để component không phụ thuộc kiểu
  của pdfjs-dist ở chunk chính, và test dựng được tài liệu giả.
*/

export interface PdfViewportLike {
  width: number;
  height: number;
  /** Ma trận PDF → px CSS. */
  transform: number[];
}

export interface PdfRenderTaskLike {
  promise: Promise<unknown>;
  cancel: () => void;
}

export interface PdfPageLike {
  getViewport: (params: { scale: number }) => PdfViewportLike;
  render: (params: {
    canvas: HTMLCanvasElement;
    viewport: PdfViewportLike;
    transform?: number[];
  }) => PdfRenderTaskLike;
  getTextContent: () => Promise<{ items: ReadonlyArray<TextItemLike | object> }>;
  cleanup?: () => unknown;
}

export interface PdfOutlineNode {
  title: string;
  dest: string | unknown[] | null;
  url?: string | null;
  items: PdfOutlineNode[];
}

export interface PdfDocumentLike {
  numPages: number;
  getPage: (pageNumber: number) => Promise<PdfPageLike>;
  getOutline: () => Promise<PdfOutlineNode[] | null>;
  getDestination: (id: string) => Promise<unknown[] | null>;
  getPageIndex: (ref: never) => Promise<number>;
  getData: () => Promise<Uint8Array>;
}

export type PdfErrorKind = 'password' | 'invalid' | 'network' | 'unknown';

export interface PdfLoadHandle {
  promise: Promise<PdfDocumentLike>;
  /** Huỷ tải hoặc giải phóng tài liệu đã mở (đổi src / gỡ component). pdf.js 6: chỉ loading task có destroy. */
  destroy: () => void;
}

export interface PdfLoadOptions {
  onProgress?: (loaded: number, total: number) => void;
}

export type PdfLoader = (src: string, options?: PdfLoadOptions) => PdfLoadHandle;
