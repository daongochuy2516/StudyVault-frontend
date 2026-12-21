// File PDF của đề thi trên máy người soạn (trước khi tải lên): đếm trang bằng pdf.js (cùng chunk lười
// với trình xem), bỏ trang bằng pdf-lib (chunk lười riêng, chỉ tải khi bấm "Bỏ trang"). Hàm ở đây
// không đụng mạng.
import type { PDFContext, PDFDict, PDFName, PDFObject } from 'pdf-lib';
import { countPdfPages } from '../files/fileChecks';

export { countPdfPages };

/**
 * Lỗi khi bỏ trang: `all_pages` = định bỏ hết mọi trang; `unreadable` = pdf-lib không mở được file;
 * `unsafe` = file mở được nhưng không tách được an toàn (stream nội dung không giải nén được, tài
 * nguyên dùng chung không lần ra được): thà không giao file còn hơn giao file sót nội dung trang đáp án.
 */
export class PdfPageRemovalError extends Error {
  readonly reason: 'all_pages' | 'unreadable' | 'unsafe';
  constructor(reason: 'all_pages' | 'unreadable' | 'unsafe', options?: { cause?: unknown }) {
    super(reason, options);
    this.reason = reason;
  }
}

/** Số trang hợp lệ (từ 1, không trùng, tăng dần) trong file `total` trang. */
export function normalizePages(pages: readonly number[], total: number): number[] {
  return [...new Set(pages)]
    .filter((p) => Number.isInteger(p) && p >= 1 && p <= total)
    .sort((a, b) => a - b);
}

/**
 * Đọc danh sách trang người soạn gõ: "5", "5, 7", "7-9", "3 – 4". Trả null khi có phần không đọc
 * được hoặc trang ngoài 1…total.
 */
export function parsePageList(text: string, total: number): number[] | null {
  const out: number[] = [];
  const parts = text
    .replace(/\s*[-–—]\s*/g, '-')
    .split(/[,;\s]+/)
    .filter((p) => p !== '');
  for (const part of parts) {
    const m = /^(\d{1,5})(?:-(\d{1,5}))?$/.exec(part);
    if (!m) return null;
    const from = Number(m[1]);
    const to = m[2] === undefined ? from : Number(m[2]);
    if (from < 1 || to < from || to > total) return null;
    for (let p = from; p <= to; p++) out.push(p);
  }
  return normalizePages(out, total);
}

/** Ghi danh sách trang gọn: [3, 4, 5, 8] → "3-5, 8". */
export function formatPageList(pages: readonly number[]): string {
  const sorted = [...new Set(pages)].sort((a, b) => a - b);
  const out: string[] = [];
  for (let i = 0; i < sorted.length;) {
    let j = i;
    while (j + 1 < sorted.length && sorted[j + 1] === (sorted[j] ?? 0) + 1) j++;
    out.push(i === j ? String(sorted[i]) : `${sorted[i]}-${sorted[j]}`);
    i = j + 1;
  }
  return out.join(', ');
}

type PdfLib = typeof import('pdf-lib');
type PdfDoc = Awaited<ReturnType<PdfLib['PDFDocument']['load']>>;

/** Khoá được giữ trên trang còn lại: chỉ thứ cần để vẽ trang (không Annots, B, Thumb… có thể trỏ sang trang đã bỏ). */
const PAGE_KEYS = new Set([
  'Type',
  'Parent',
  'MediaBox',
  'CropBox',
  'BleedBox',
  'TrimBox',
  'ArtBox',
  'Rotate',
  'Resources',
  'Contents',
  'Group',
  'UserUnit',
]);

// Chỉ kiểu (import type bị xoá khi build): pdf-lib vẫn nằm trong chunk lười.
type PdfObj = PDFObject;
type PdfDictT = PDFDict;
type PdfNameT = PDFName;

/** Các loại tài nguyên được tỉa theo tên (mọi loại có thể trỏ tới thứ vẽ ra được). */
const RESOURCE_KINDS = [
  'XObject',
  'Pattern',
  'Shading',
  'ExtGState',
  'Font',
  'ColorSpace',
  'Properties',
];

/** Stream nội dung không giải nén / không đọc được: không tách an toàn. */
function unsafe(): never {
  throw new PdfPageRemovalError('unsafe');
}

/** Nội dung đã giải nén của một (mảng) stream; hỏng → unsafe. */
function streamsText(lib: PdfLib, ctx: PDFContext, value: PdfObj | undefined): string {
  if (value === undefined) return '';
  const target = ctx.lookup(value);
  const streams =
    target instanceof lib.PDFArray ? target.asArray().map((o) => ctx.lookup(o)) : [target];
  let text = '';
  for (const s of streams) {
    if (!(s instanceof lib.PDFRawStream)) unsafe();
    let bytes: Uint8Array;
    try {
      bytes = lib.decodePDFRawStream(s).decode();
    } catch {
      unsafe();
    }
    for (let i = 0; i < bytes.length; i += 8192) {
      text += String.fromCharCode(...bytes.subarray(i, i + 8192));
    }
    text += '\n';
  }
  return text;
}

/** Mọi tên `/Ten` trong nội dung (thừa còn hơn thiếu: tên trong chuỗi / ảnh nhúng cũng tính). */
function namesIn(lib: PdfLib, text: string): Set<PdfNameT> {
  const out = new Set<PdfNameT>();
  for (const m of text.matchAll(/\/([^\s/[\]()<>{}%]+)/g)) out.add(lib.PDFName.of(m[1] ?? ''));
  return out;
}

/**
 * Thứ có nội dung riêng (form XObject, tiling pattern, font Type3, nhóm SMask của ExtGState) nằm
 * trong một tài nguyên. `own`: từ điển Resources riêng của nó (không có thì dùng tài nguyên của
 * nơi gọi nó, theo chuẩn PDF).
 */
interface Holder {
  key: object;
  text: () => string;
  own: PdfDictT | undefined;
  setOwn: (next: PdfDictT) => void;
}

function holdersOf(lib: PdfLib, ctx: PDFContext, value: PdfObj, depth = 0): Holder[] {
  const { PDFDict, PDFName, PDFStream } = lib;
  const R = PDFName.of('Resources');
  const target = ctx.lookup(value);
  if (target instanceof PDFStream) {
    const dict = target.dict;
    const isForm = dict.get(PDFName.of('Subtype')) === PDFName.of('Form');
    const isTiling = String(dict.get(PDFName.of('PatternType'))) === '1';
    if (!isForm && !isTiling) return [];
    return [
      {
        key: target,
        text: () => streamsText(lib, ctx, target as PdfObj),
        own: dict.lookupMaybe(R, PDFDict),
        setOwn: (next) => dict.set(R, next),
      },
    ];
  }
  if (!(target instanceof PDFDict) || depth > 2) return [];
  const out: Holder[] = [];
  if (target.get(PDFName.of('Subtype')) === PDFName.of('Type3')) {
    const procs = target.lookupMaybe(PDFName.of('CharProcs'), PDFDict);
    out.push({
      key: target,
      text: () => (procs?.values() ?? []).map((v) => streamsText(lib, ctx, v as PdfObj)).join('\n'),
      own: target.lookupMaybe(R, PDFDict),
      setOwn: (next) => target.set(R, next),
    });
  }
  // ExtGState: SMask { G: form }; pattern tô màu bằng shading cũng có thể mang ExtGState.
  for (const k of ['SMask', 'ExtGState']) {
    const inner = target.get(PDFName.of(k));
    if (inner === undefined) continue;
    const innerObj = ctx.lookup(inner);
    if (innerObj instanceof PDFDict) {
      const g = innerObj.get(PDFName.of('G'));
      if (g !== undefined) out.push(...holdersOf(lib, ctx, g, depth + 1));
      out.push(...holdersOf(lib, ctx, inner, depth + 1));
    }
  }
  return out;
}

/**
 * Tên tài nguyên trong `resources` mà nội dung `text` dùng, cộng tên mà các thứ không có Resources
 * riêng (dùng chung tài nguyên này) gọi, lặp tới khi không thêm tên nào.
 */
function usedNames(
  lib: PdfLib,
  ctx: PDFContext,
  kinds: (PdfDictT | undefined)[],
  text: string,
): Set<PdfNameT> {
  const used = namesIn(lib, text);
  const inline = new Set<object>();
  for (let grew = true; grew;) {
    grew = false;
    for (const dict of kinds) {
      for (const [name, value] of dict?.entries() ?? []) {
        if (!used.has(name)) continue;
        for (const h of holdersOf(lib, ctx, value as PdfObj)) {
          if (h.own || inline.has(h.key)) continue;
          inline.add(h.key);
          for (const n of namesIn(lib, h.text())) {
            if (!used.has(n)) {
              used.add(n);
              grew = true;
            }
          }
        }
      }
    }
  }
  return used;
}

/**
 * Từ điển Resources mới chỉ giữ tài nguyên mà nội dung `text` dùng (usedNames). Thứ có Resources
 * riêng thì tỉa đệ quy theo nội dung của chính nó (sửa tại chỗ trong file nguồn: trang bị bỏ không
 * được chép).
 */
function pruneResources(
  lib: PdfLib,
  ctx: PDFContext,
  resources: PdfDictT,
  text: string,
  done: Set<object>,
): PdfDictT {
  const { PDFDict, PDFName } = lib;
  const kinds = RESOURCE_KINDS.map((k) => resources.lookupMaybe(PDFName.of(k), PDFDict));
  const used = usedNames(lib, ctx, kinds, text);
  const next = resources.clone(ctx);
  RESOURCE_KINDS.forEach((kind, i) => {
    const dict = kinds[i];
    if (!dict) return;
    const kept = ctx.obj({});
    for (const [name, value] of dict.entries()) {
      if (!used.has(name)) continue;
      kept.set(name, value);
      for (const h of holdersOf(lib, ctx, value as PdfObj)) {
        if (!h.own || done.has(h.key)) continue;
        done.add(h.key);
        h.setOwn(pruneResources(lib, ctx, h.own, h.text(), done));
      }
    }
    next.set(PDFName.of(kind), kept);
  });
  return next;
}

/**
 * Lưới an toàn sau khi chép: trong file mới, mọi tài nguyên vẽ được (ở trang và trong form / pattern /
 * font Type3 có Resources riêng) phải được nội dung tương ứng gọi tên. Sót thứ gì (đường tham chiếu
 * không lường trước) thì không giao file.
 */
function assertPruned(lib: PdfLib, out: PdfDoc): void {
  const { PDFDict, PDFName } = lib;
  const ctx = out.context;
  const seen = new Set<object>();
  const check = (resources: PdfDictT | undefined, text: string) => {
    if (!resources) return;
    const kinds = RESOURCE_KINDS.map((k) => resources.lookupMaybe(PDFName.of(k), PDFDict));
    const used = usedNames(lib, ctx, kinds, text);
    for (const dict of kinds) {
      for (const [name, value] of dict?.entries() ?? []) {
        if (!used.has(name)) throw new PdfPageRemovalError('unsafe');
        for (const h of holdersOf(lib, ctx, value as PdfObj)) {
          if (!h.own || seen.has(h.key)) continue;
          seen.add(h.key);
          check(h.own, h.text());
        }
      }
    }
  };
  for (const page of out.getPages()) {
    check(page.node.Resources(), streamsText(lib, ctx, page.node.get(PDFName.of('Contents'))));
  }
}

/**
 * File PDF mới bỏ các trang `pages` (đếm từ 1, theo file `file`). Giữ tên file. Không bỏ được hết mọi
 * trang. PDF có mật khẩu / hỏng → PdfPageRemovalError('unreadable').
 *
 * Không dùng `removePage`: pdf-lib vẫn ghi mọi object vào file nên nội dung trang đã bỏ (đáp án) còn
 * nguyên, ai có file cũng đọc được. Thay vào đó dựng file MỚI chỉ chép các trang còn lại, mỗi trang chỉ
 * giữ khoá cần để vẽ (PAGE_KEYS) và các tài nguyên (ảnh, form, pattern, font, ExtGState…) mà nội dung
 * của nó gọi tên, tỉa đệ quy (pruneResources). Mất mục lục, siêu dữ liệu, form, liên kết, chú thích
 * của file gốc. Cuối cùng kiểm lại: file mới chỉ có đúng các trang giữ lại và không còn tài nguyên
 * nào không được gọi tên (assertPruned). Stream nội dung hỏng → PdfPageRemovalError('unsafe').
 */
export async function removePdfPages(file: File, pages: readonly number[]): Promise<File> {
  const lib = await import('pdf-lib');
  const { PDFDocument, PDFDict, PDFName } = lib;
  let doc: PdfDoc;
  try {
    doc = await PDFDocument.load(new Uint8Array(await file.arrayBuffer()));
  } catch (cause) {
    throw new PdfPageRemovalError('unreadable', { cause });
  }
  const total = doc.getPageCount();
  const drop = new Set(normalizePages(pages, total));
  if (drop.size >= total) throw new PdfPageRemovalError('all_pages');
  const keep = Array.from({ length: total }, (_, i) => i).filter((i) => !drop.has(i + 1));
  let bytes: Uint8Array;
  try {
    const done = new Set<object>();
    for (const i of keep) {
      const leaf = doc.getPage(i).node;
      const resources = leaf.Resources();
      if (resources) {
        const text = streamsText(lib, doc.context, leaf.get(PDFName.of('Contents')));
        leaf.set(PDFName.of('Resources'), pruneResources(lib, doc.context, resources, text, done));
      }
      for (const key of leaf.keys()) {
        if (!PAGE_KEYS.has(key.decodeText())) leaf.delete(key);
      }
    }
    const out = await PDFDocument.create();
    for (const page of await out.copyPages(doc, keep)) out.addPage(page);
    assertPruned(lib, out);
    // Lưới an toàn: còn từ điển trang nào ngoài các trang đã thêm (bị kéo theo qua tham chiếu) thì
    // không giao file này.
    let pageDicts = 0;
    for (const [, obj] of out.context.enumerateIndirectObjects()) {
      if (obj instanceof PDFDict && obj.get(PDFName.of('Type')) === PDFName.of('Page')) pageDicts++;
    }
    if (pageDicts !== keep.length) throw new Error('stray_page');
    bytes = await out.save();
  } catch (cause) {
    if (cause instanceof PdfPageRemovalError) throw cause;
    throw new PdfPageRemovalError('unreadable', { cause });
  }
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  return new File([buffer], file.name, { type: 'application/pdf', lastModified: Date.now() });
}

/**
 * File đề đang chọn (chỉ trong bộ nhớ của tab). `original` là file người soạn chọn; `file` là file sẽ
 * tải lên (đã bỏ các trang `removed`, đếm theo file gốc). Bảng đáp án ghi trang theo file gốc; lúc
 * xem trước / lưu thì đánh lại theo `file` (removePagesFromAnswerKey).
 */
export interface PaperPdf {
  original: File;
  originalPages: number;
  file: File;
  /** blob: URL của `file` cho trình xem; thu hồi khi file đổi (usePaperPdf). */
  url: string;
  pages: number;
  removed: number[];
}

/** blob: URL của một file; '' khi trình duyệt (jsdom) không tạo được. */
export function objectUrl(blob: Blob): string {
  try {
    return typeof URL.createObjectURL === 'function' ? URL.createObjectURL(blob) : '';
  } catch {
    return '';
  }
}

export function revokeObjectUrl(url: string): void {
  if (url && typeof URL.revokeObjectURL === 'function') URL.revokeObjectURL(url);
}
