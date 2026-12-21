// Phần SVLF của wizard "Nhập bằng AI" (P4-21, 07 §2.6): bóc khối ````markdown của từng lô, lấy front
// matter của lô 1, nối thân bài các lô theo thứ tự (cách một dòng trống), rồi kiểm trên bài đã nối.
// Front matter chép lại ở các lô sau được bỏ qua; khác lô 1 thì cảnh báo.
import {
  extractMarkdownBlocks,
  parseSvlf,
  SVLF_KEYS,
  type SvlfDocument,
  type SvlfIssue,
  type SvlfParseResult,
} from '../../../formats/svlf';
import type { PastedBatch } from './draft';

/** Định dạng kết quả wizard đang đọc. */
export type WizardFormat = 'svqf' | 'svlf';

const SVLF_FENCE_RE = /^[ \t]*(`{3,}|~{3,})[ \t]*(markdown|md|svlf)\b/im;
const SVLF_FRONT_RE = /^---[ \t]*\n(?:[^\n]*\n){0,8}?format[ \t]*:[ \t]*["']?studyvault\.lesson/m;

/**
 * Đoán định dạng của chữ đã dán khi chưa chọn mẫu: có khối ```markdown hoặc front matter
 * `format: studyvault.lesson` là bài học, còn lại coi là quiz (khối ```json).
 */
export function detectFormat(text: string): WizardFormat {
  if (/^[ \t]*(`{3,}|~{3,})[ \t]*json\b/im.test(text)) return 'svqf';
  return SVLF_FENCE_RE.test(text) || SVLF_FRONT_RE.test(text.replace(/\r\n?/g, '\n'))
    ? 'svlf'
    : 'svqf';
}

interface SplitBlock {
  /** Các dòng front matter (gồm cả hai dòng `---`); null = khối không có front matter. */
  frontMatter: string[] | null;
  body: string;
  /** Dòng (từ 1, trong khối) của dòng đầu thân bài. */
  bodyLine: number;
}

const YAML_LINE_RE = /^(?:[A-Za-z_][\w-]*[ \t]*:|[ \t]+\S|-[ \t]|#)/;
const SVLF_KEY_RE = new RegExp(`^(?:${SVLF_KEYS.join('|')})[ \\t]*:`);

/**
 * Các dòng giữa hai dòng `---` có phải front matter không: mọi dòng là dòng YAML (`khoá:`, dòng
 * thụt vào, `- mục`, chú thích) và có ít nhất một khoá SVLF. Lô sau không chép front matter mà
 * thân bài mở đầu bằng vạch `---` thì không được nuốt mất đoạn tới vạch kế tiếp.
 */
function looksLikeFrontMatter(inner: readonly string[]): boolean {
  let hasKey = false;
  for (const line of inner) {
    if (line.trim() === '') continue;
    if (!YAML_LINE_RE.test(line)) return false;
    if (SVLF_KEY_RE.test(line)) hasKey = true;
  }
  return hasKey;
}

function splitBlock(block: string): SplitBlock {
  const lines = block.split('\n');
  let bodyStart = 0;
  let frontMatter: string[] | null = null;
  if ((lines[0] ?? '').trim() === '---') {
    for (let i = 1; i < lines.length; i++) {
      const l = (lines[i] ?? '').trim();
      if (l === '---' || l === '...') {
        if (looksLikeFrontMatter(lines.slice(1, i))) {
          frontMatter = lines.slice(0, i + 1);
          bodyStart = i + 1;
        }
        break;
      }
    }
    // Front matter không đóng: để nguyên khối, parseSvlf báo E_YAML.
  }
  while (bodyStart < lines.length && (lines[bodyStart] ?? '').trim() === '') bodyStart++;
  return {
    frontMatter,
    body: lines.slice(bodyStart).join('\n').trimEnd(),
    bodyLine: bodyStart + 1,
  };
}

const STATUS_LINE_RE = /^[ \t]*(?:\*\*)?(?:HẾT|Còn tiếp\b)/iu;
const IMAGE_LIST_HEAD_RE = /^[ \t]*(?:\*\*)?Ảnh cần tải lên[ \t]*:?(?:\*\*)?[ \t]*$/iu;
const LIST_LINE_RE = /^[ \t]*[-*+][ \t]+\S/;

/** Bỏ dòng trạng thái lô ("HẾT", "Còn tiếp…") và danh sách "Ảnh cần tải lên:" ở cuối. */
export function stripBatchTail(text: string): string {
  const lines = text.split('\n');
  let end = lines.length;
  const skipBlank = () => {
    while (end > 0 && (lines[end - 1] ?? '').trim() === '') end--;
  };
  skipBlank();
  if (end > 0 && STATUS_LINE_RE.test(lines[end - 1] ?? '')) end--;
  skipBlank();
  let k = end;
  while (k > 0 && LIST_LINE_RE.test(lines[k - 1] ?? '')) k--;
  if (k < end && k > 0 && IMAGE_LIST_HEAD_RE.test(lines[k - 1] ?? '')) end = k - 1;
  return lines.slice(0, end).join('\n').trimEnd();
}

/** So front matter theo nội dung (bỏ khoảng trắng đầu / cuối dòng, dòng trống). */
function sameFrontMatter(a: readonly string[], b: readonly string[]): boolean {
  const norm = (x: readonly string[]) =>
    x
      .map((l) => l.trim())
      .filter((l) => l !== '')
      .join('\n');
  return norm(a) === norm(b);
}

export interface LessonBatchReport {
  id: string;
  index: number;
  chars: number;
  /** Số khối ```markdown (0 = lấy cả văn bản). */
  blocks: number;
  /** Front matter khác lô 1 (bị bỏ qua, chỉ cảnh báo). */
  frontMatterDiffers: boolean;
  /** Lô không có nội dung bài học nào. */
  empty: boolean;
}

/** Một đoạn thân bài trong bài đã nối, để đổi số dòng về "lô N, dòng M". */
interface Segment {
  /** Dòng (từ 1) trong văn bản đã nối. */
  from: number;
  to: number;
  batch: number;
  /** Dòng trong khối của lô ứng với `from`. */
  line: number;
}

export interface LessonAnalysis {
  batches: LessonBatchReport[];
  /** Tài liệu SVLF đã nối (front matter lô 1 + thân bài các lô). */
  text: string;
  result: SvlfParseResult;
  /** null khi còn lỗi. */
  doc: SvlfDocument | null;
  errors: SvlfIssue[];
  warnings: SvlfIssue[];
  /** Số thứ tự (từ 0) các lô có front matter khác lô 1. */
  frontMatterMismatch: number[];
  /** Tên `asset:` chưa có trong không gian (chỉ khi biết danh sách asset). */
  missingAssets: string[];
  /** Đổi số dòng của lỗi (trong văn bản đã nối) về lô + dòng trong khối của lô đó. */
  locate: (line: number) => { batch: number; line: number } | null;
}

export interface LessonAnalyzeOptions {
  /** Tên asset đã có trong không gian đích; không truyền thì không kiểm ảnh thiếu. */
  assets?: Iterable<string>;
}

/** Kiểm các lô SVLF đã dán (theo thứ tự dán). */
export function analyzeLessonBatches(
  batches: readonly PastedBatch[],
  options: LessonAnalyzeOptions = {},
): LessonAnalysis {
  const reports: LessonBatchReport[] = [];
  const mismatch: number[] = [];
  let frontMatter: string[] | null = null;
  let fmBatch = 0;
  const bodies: { body: string; batch: number; line: number }[] = [];

  batches.forEach((b, index) => {
    const ex = extractMarkdownBlocks(b.text);
    const report: LessonBatchReport = {
      id: b.id,
      index,
      chars: b.text.length,
      blocks: ex.fenced ? ex.blocks.length : 0,
      frontMatterDiffers: false,
      empty: true,
    };
    for (const raw of ex.blocks) {
      // Không có khối ```markdown: cả câu trả lời là bài, bỏ phần đuôi ngoài bài (danh sách ảnh,
      // dòng trạng thái lô).
      const block = ex.fenced ? raw : stripBatchTail(raw);
      if (block.trim() === '') continue;
      report.empty = false;
      const part = splitBlock(block);
      if (part.frontMatter) {
        if (!frontMatter) {
          frontMatter = part.frontMatter;
          fmBatch = index;
        } else if (!sameFrontMatter(frontMatter, part.frontMatter) && !report.frontMatterDiffers) {
          report.frontMatterDiffers = true;
          mismatch.push(index);
        }
      } else if (!frontMatter && bodies.length === 0) {
        // Khối đầu tiên không có front matter: đưa nguyên khối cho parseSvlf để báo E_FRONT_MATTER.
        bodies.push({ body: block.trimEnd(), batch: index, line: 1 });
        continue;
      }
      if (part.body !== '') bodies.push({ body: part.body, batch: index, line: part.bodyLine });
    }
    reports.push(report);
  });

  // Ghép: front matter, dòng trống, các thân bài cách nhau một dòng trống.
  const out: string[] = [];
  const segments: Segment[] = [];
  const fm: string[] = frontMatter ?? [];
  if (fm.length > 0) {
    out.push(...fm);
    segments.push({ from: 1, to: fm.length, batch: fmBatch, line: 1 });
  }
  for (const part of bodies) {
    if (out.length > 0) out.push('');
    const from = out.length + 1;
    const lines = part.body.split('\n');
    out.push(...lines);
    segments.push({ from, to: from + lines.length - 1, batch: part.batch, line: part.line });
  }
  const text = out.join('\n');
  const result = parseSvlf(text, options.assets ? { assets: options.assets } : {});
  const known = options.assets ? new Set(options.assets) : null;

  return {
    batches: reports,
    text,
    result,
    doc: result.data,
    errors: result.errors,
    warnings: result.warnings,
    frontMatterMismatch: mismatch,
    missingAssets: known ? result.assetRefs.filter((n) => !known.has(n)) : [],
    locate: (line) => {
      const seg = segments.find((s) => line >= s.from && line <= s.to);
      return seg ? { batch: seg.batch, line: seg.line + (line - seg.from) } : null;
    },
  };
}
