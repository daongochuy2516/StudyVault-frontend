// SVLF v1 / v2 (StudyVault Lesson Format): Markdown có front matter YAML. v2 thêm khối `:::quiz`
// (câu hỏi nhúng, P6-16, ./quizBlocks); parser nhận cả hai version. Tách front matter + thân bài,
// kiểm bằng zod, cảnh báo, mục lục, thời gian đọc, tham chiếu `asset:`.
// Đặc tả: docs/project/baseline/07-content-formats.md §2. Schema ở đây là nguồn sự thật.
//
// Front matter dùng một tập con YAML (không thêm thư viện): `khoá: giá trị` một cấp; giá trị là
// chuỗi (trơn, "kép", 'đơn'), số, true/false, null/~, danh sách `[a, b]` hoặc các dòng `- a`,
// khối `|` / `>`. Map lồng nhau, anchor, tag… báo E_YAML. Chuỗi trơn có `: ` vẫn nhận (YAML chuẩn
// báo lỗi, nhưng tiêu đề kiểu "Câu 1: Đổi hệ" rất hay gặp trong câu trả lời của AI).
//
// Slug của heading (mục lục, anchor): bỏ dấu tiếng Việt (đ → d), chữ thường, ký tự khác [a-z0-9]
// gộp thành '-' (`slugify` của lib/text, ≤ 80 ký tự), rỗng thì 'muc'; trùng thì thêm -1, -2…
// theo thứ tự xuất hiện như github-slugger. Slugger chạy qua MỌI heading (cấp 1–6, cả setext) để
// đánh số trùng giống hệt trình hiển thị; trình hiển thị Markdown phải dùng `createSlugger` +
// `headingText` (hoặc `listHeadings`) để gắn id, không tự sinh theo cách khác.
import { z } from 'zod';
import { slugify } from '../lib/text';
import { normalizeText } from './extractJson';
import { type IssueParams, pathToString } from './issues';
import { lintInlineQuestion, parseInlineQuestion } from './quizEmbed';
import { QUIZ_EMBED_MAX_REFS, scanQuizBlocks, type QuizBlock } from './quizBlocks';

export const SVLF_FORMAT = 'studyvault.lesson';
/**
 * Version mẫu prompt và Claude Skill ghi ra (bản mới nhất; `serializeSvlf` cũng vậy, chưa có nơi gọi
 * ngoài test). Lên 2 ở bước 2 của P6-16 (D-46), sau khi trình hiển thị `:::quiz` đã lên site prod; parser
 * vẫn nhận v1 (SVLF_SUPPORTED_VERSIONS).
 */
export const SVLF_VERSION = 2;
/** Các version parser nhận. */
export const SVLF_SUPPORTED_VERSIONS = [1, 2] as const;
export type SvlfVersion = (typeof SVLF_SUPPORTED_VERSIONS)[number];
/** Version đầu tiên có khối `:::quiz`. */
export const SVLF_QUIZ_VERSION = 2;

/** Giới hạn; SQL (009_lessons_files: lessons, items) phải khớp. */
export const SVLF_LIMITS = {
  body: 500_000,
  /** Thân bài dài hơn thì cảnh báo W_LARGE (nên tách bài). */
  largeBody: 200_000,
  title: 200,
  summary: 500,
  tags: 20,
  tag: 50,
  tocEntries: 1000,
  tocText: 300,
  slug: 80,
  readingMinutes: 10_000,
  assetName: 120,
} as const;

/** Số chữ đọc được mỗi phút (tiếng Việt tính theo âm tiết cách nhau bởi khoảng trắng). */
export const WORDS_PER_MINUTE = 200;

export const SVLF_LAYOUTS = ['flow', 'paged'] as const;
export type SvlfLayout = (typeof SVLF_LAYOUTS)[number];

/** Khoá front matter được hiểu; khoá khác chỉ cảnh báo W_UNKNOWN_KEY rồi bỏ. */
export const SVLF_KEYS = ['format', 'version', 'title', 'summary', 'tags', 'layout'] as const;

/** Thẻ HTML rehype-sanitize cho qua (07 §2.3); thẻ khác bị lọc → W_HTML. */
export const SVLF_ALLOWED_HTML = ['details', 'summary', 'kbd', 'sub', 'sup', 'mark', 'br'] as const;

/** Tên asset hợp lệ (khớp check `assets.name` ở 009): chữ thường, [a-z0-9._-], không kết thúc bằng '.'. */
export const ASSET_NAME_RE = /^[a-z0-9](?:[a-z0-9._-]*[a-z0-9_-])?$/;

// ---- Mã lỗi / cảnh báo ---------------------------------------------------------------------

export const SVLF_ERROR_CODES = [
  'E_FRONT_MATTER',
  'E_YAML',
  'E_FORMAT',
  'E_REQUIRED',
  'E_INVALID',
  'E_LIMIT',
] as const;
export type SvlfErrorCode = (typeof SVLF_ERROR_CODES)[number];

export const SVLF_WARNING_CODES = [
  'W_UNKNOWN_KEY',
  'W_H1',
  'W_HEADING_SKIP',
  'W_CODE_LANG',
  'W_HTML',
  'W_MISSING_ASSET',
  'W_ASSET_NAME',
  'W_LARGE',
  'W_TOC_LIMIT',
  // Khối `:::quiz` (v2, 07 §2.7)
  'W_QUIZ_V1',
  'W_QUIZ_SYNTAX',
  'W_QUIZ_REFS',
  'W_QUIZ_JSON',
  'W_QUIZ_QUESTION',
  'W_QUIZ_ESCAPE',
  'W_QUIZ_PREFIX',
] as const;
export type SvlfWarningCode = (typeof SVLF_WARNING_CODES)[number];

export type SvlfIssueCode = SvlfErrorCode | SvlfWarningCode;

export interface SvlfIssue {
  code: SvlfIssueCode;
  /** `frontMatter`, `frontMatter.tags[2]`, `body`; '' = cả tài liệu. */
  path: string;
  /** Dòng (từ 1) trong văn bản SVLF đã chuẩn hoá (`SvlfParseResult.text`), nếu biết. */
  line: number | null;
  params?: IssueParams;
  /** Thông điệp gốc để gỡ lỗi; không hiển thị thẳng cho người dùng. */
  detail?: string;
}

function isSvlfErrorCode(v: unknown): v is SvlfErrorCode {
  return typeof v === 'string' && (SVLF_ERROR_CODES as readonly string[]).includes(v);
}

// ---- YAML tập con ----------------------------------------------------------------------------

export type YamlScalar = string | number | boolean | null;
export type YamlValue = YamlScalar | YamlScalar[];

export type YamlResult =
  | { ok: true; value: Map<string, YamlValue>; lines: Map<string, number> }
  | { ok: false; line: number; message: string };

class YamlError extends Error {
  readonly line: number;
  constructor(line: number, message: string) {
    super(message);
    this.line = line;
  }
}

/** Bỏ chú thích ` # …` ở cuối giá trị trơn. */
function stripComment(s: string): string {
  const m = /(^|[ \t])#/.exec(s);
  return (m ? s.slice(0, m.index) : s).trim();
}

function plainScalar(s: string): YamlScalar {
  const v = stripComment(s);
  if (v === '' || v === '~' || /^(null|Null|NULL)$/.test(v)) return null;
  if (/^(true|True|TRUE)$/.test(v)) return true;
  if (/^(false|False|FALSE)$/.test(v)) return false;
  if (/^[-+]?\d+$/.test(v)) {
    const n = Number(v);
    if (Number.isSafeInteger(n)) return n;
  }
  if (/^[-+]?(\d+\.\d*|\.\d+)([eE][-+]?\d+)?$/.test(v)) return Number(v);
  return v;
}

/** Chuỗi trong nháy ở đầu `s`; trả giá trị và phần còn lại sau dấu nháy đóng. */
function quoted(s: string, line: number): { value: string; rest: string } {
  const q = s[0];
  if (q === '"') {
    for (let i = 1; i < s.length; i++) {
      if (s[i] === '\\') {
        i++;
        continue;
      }
      if (s[i] === '"') {
        try {
          return { value: JSON.parse(s.slice(0, i + 1)) as string, rest: s.slice(i + 1) };
        } catch {
          throw new YamlError(line, 'invalid escape in double-quoted string');
        }
      }
    }
    throw new YamlError(line, 'unterminated double-quoted string');
  }
  let out = '';
  for (let i = 1; i < s.length; i++) {
    if (s[i] === "'") {
      if (s[i + 1] === "'") {
        out += "'";
        i++;
        continue;
      }
      return { value: out, rest: s.slice(i + 1) };
    }
    out += s[i];
  }
  throw new YamlError(line, 'unterminated single-quoted string');
}

function scalar(s: string, line: number): YamlScalar {
  const t = s.trim();
  if (t.startsWith('"') || t.startsWith("'")) {
    const { value, rest } = quoted(t, line);
    if (stripComment(rest) !== '') throw new YamlError(line, 'unexpected text after quoted string');
    return value;
  }
  if (t.startsWith('[') || t.startsWith('{')) {
    throw new YamlError(line, 'nested collections are not supported');
  }
  return plainScalar(t);
}

/** `[a, "b, c", 3]` → mảng scalar. */
function flowSequence(s: string, line: number): YamlScalar[] {
  const items: YamlScalar[] = [];
  let i = 1;
  const n = s.length;
  for (;;) {
    while (i < n && /[ \t]/.test(s[i] ?? '')) i++;
    if (i >= n) throw new YamlError(line, 'unterminated flow sequence');
    if (s[i] === ']') {
      if (stripComment(s.slice(i + 1)) !== '')
        throw new YamlError(line, 'text after flow sequence');
      return items;
    }
    let item: YamlScalar;
    if (s[i] === '"' || s[i] === "'") {
      const { value, rest } = quoted(s.slice(i), line);
      item = value;
      i = n - rest.length;
    } else {
      let j = i;
      while (j < n && s[j] !== ',' && s[j] !== ']') {
        if (s[j] === '[' || s[j] === '{')
          throw new YamlError(line, 'nested collections are not supported');
        j++;
      }
      item = plainScalar(s.slice(i, j));
      i = j;
    }
    items.push(item);
    while (i < n && /[ \t]/.test(s[i] ?? '')) i++;
    if (i >= n) throw new YamlError(line, 'unterminated flow sequence');
    if (s[i] === ',') {
      i++;
      continue;
    }
    if (s[i] !== ']') throw new YamlError(line, 'expected , or ] in flow sequence');
  }
}

/**
 * Phân tích front matter (không gồm hai dòng `---`). `firstLine` = số dòng của dòng đầu tiên
 * trong văn bản gốc, để báo lỗi đúng chỗ.
 */
export function parseFrontMatterYaml(src: string, firstLine = 1): YamlResult {
  const lines = src.split('\n');
  const value = new Map<string, YamlValue>();
  const keyLines = new Map<string, number>();
  try {
    for (let i = 0; i < lines.length; i++) {
      const raw = lines[i] ?? '';
      const ln = firstLine + i;
      if (/^\s*(#.*)?$/.test(raw)) continue;
      if (/^\s/.test(raw)) throw new YamlError(ln, 'unexpected indentation');
      if (/^-(\s|$)/.test(raw)) throw new YamlError(ln, 'front matter must be a mapping');
      const m = /^([A-Za-z_][A-Za-z0-9_-]*)[ \t]*:(?:[ \t]+(.*))?$/.exec(raw);
      if (!m) throw new YamlError(ln, 'expected "key: value"');
      const key = m[1] ?? '';
      if (value.has(key)) throw new YamlError(ln, `duplicate key "${key}"`);
      const rest = (m[2] ?? '').trim();
      keyLines.set(key, ln);

      if (rest === '' || rest.startsWith('#')) {
        // Danh sách dạng khối (các dòng "- a"), hoặc null.
        const items: YamlScalar[] = [];
        let j = i + 1;
        let last = i;
        for (; j < lines.length; j++) {
          const l = lines[j] ?? '';
          if (/^\s*(#.*)?$/.test(l)) continue;
          const item = /^[ \t]*-(?:[ \t]+(.*))?$/.exec(l);
          if (!item) break;
          items.push(scalar(item[1] ?? '', firstLine + j));
          last = j;
        }
        i = last;
        value.set(key, items.length > 0 ? items : null);
      } else if (rest.startsWith('|') || rest.startsWith('>')) {
        const header = /^([|>])([+-]?)[ \t]*(#.*)?$/.exec(rest);
        if (!header) throw new YamlError(ln, 'invalid block scalar header');
        const block: string[] = [];
        let indent: number | null = null;
        let j = i + 1;
        for (; j < lines.length; j++) {
          const l = lines[j] ?? '';
          if (l.trim() === '') {
            block.push('');
            continue;
          }
          const ind = /^[ \t]*/.exec(l)?.[0].length ?? 0;
          if (ind === 0) break;
          indent ??= ind;
          if (ind < indent) throw new YamlError(firstLine + j, 'bad indentation in block scalar');
          block.push(l.slice(indent));
        }
        i = j - 1;
        while (block.length > 0 && block[block.length - 1] === '') block.pop();
        const text =
          header[1] === '|'
            ? block.join('\n')
            : block.reduce((acc, l) => {
                if (l === '') return `${acc}\n`;
                return acc === '' || acc.endsWith('\n') ? acc + l : `${acc} ${l}`;
              }, '');
        value.set(key, text);
      } else if (rest.startsWith('[')) {
        value.set(key, flowSequence(rest, ln));
      } else if (rest.startsWith('{')) {
        throw new YamlError(ln, 'nested mappings are not supported');
      } else {
        value.set(key, scalar(rest, ln));
      }
    }
  } catch (e) {
    if (e instanceof YamlError) return { ok: false, line: e.line, message: e.message };
    throw e;
  }
  return { ok: true, value, lines: keyLines };
}

/** Chuỗi YAML an toàn cho một scalar (dùng khi xuất SVLF). */
function yamlScalar(v: YamlScalar): string {
  if (v === null) return 'null';
  if (typeof v !== 'string') return String(v);
  const plainOk =
    v !== '' &&
    v === v.trim() &&
    !/^[-?:,[\]{}#&*!|>'"%@`~]/.test(v) &&
    !/[:#,[\]{}]/.test(v) &&
    !/[\n\t]/.test(v) &&
    typeof plainScalar(v) === 'string';
  return plainOk ? v : JSON.stringify(v);
}

// ---- Quét thân bài theo dòng (biết đang ở trong code fence hay không) ----------------------------

const FENCE_RE = /^[ \t]*(`{3,}|~{3,})(.*)$/;

interface ScannedLine {
  text: string;
  /** Chỉ số dòng trong thân bài (từ 0). */
  index: number;
  kind: 'text' | 'fence-open' | 'fence-close' | 'code';
  /** Ngôn ngữ của fence mở (chữ thường, có thể rỗng). */
  lang?: string;
}

function scanLines(body: string): ScannedLine[] {
  const out: ScannedLine[] = [];
  let open: { ch: string; len: number } | null = null;
  body.split('\n').forEach((text, index) => {
    const m = FENCE_RE.exec(text);
    if (open === null) {
      const fence = m?.[1];
      const info = (m?.[2] ?? '').trim();
      // Fence backtick không được có backtick trong info string (CommonMark).
      if (fence && !(fence[0] === '`' && info.includes('`'))) {
        open = { ch: fence[0] ?? '`', len: fence.length };
        out.push({
          text,
          index,
          kind: 'fence-open',
          lang: (info.split(/\s+/)[0] ?? '').toLowerCase(),
        });
      } else {
        out.push({ text, index, kind: 'text' });
      }
      return;
    }
    const fence = m?.[1];
    if (fence && fence[0] === open.ch && fence.length >= open.len && (m?.[2] ?? '').trim() === '') {
      open = null;
      out.push({ text, index, kind: 'fence-close' });
    } else {
      out.push({ text, index, kind: 'code' });
    }
  });
  return out;
}

/**
 * Bỏ code inline (`…`) để không bắt nhầm `asset:` / thẻ HTML trong code. Theo CommonMark: chuỗi
 * N dấu ` mở code, đóng bằng chuỗi đúng N dấu ` kế tiếp; không có thì giữ nguyên là chữ.
 * Tuyến tính (regex backreference cũ chạy bậc hai trên dòng nhiều dấu `, treo tab).
 */
function stripInlineCode(line: string): string {
  if (!line.includes('`')) return line;
  // Các chuỗi dấu ` liền nhau: vị trí bắt đầu, độ dài.
  const runs: { start: number; len: number }[] = [];
  for (let i = 0; i < line.length;) {
    if (line[i] !== '`') {
      i++;
      continue;
    }
    let j = i;
    while (j < line.length && line[j] === '`') j++;
    runs.push({ start: i, len: j - i });
    i = j;
  }
  // nextSame[k] = chỉ số chuỗi kế tiếp sau k có cùng độ dài (hoặc -1).
  const nextSame = new Array<number>(runs.length).fill(-1);
  const lastByLen = new Map<number, number>();
  for (let k = runs.length - 1; k >= 0; k--) {
    const len = runs[k]?.len ?? 0;
    nextSame[k] = lastByLen.get(len) ?? -1;
    lastByLen.set(len, k);
  }
  let out = '';
  let last = 0;
  for (let k = 0; k < runs.length; k++) {
    const close = nextSame[k] ?? -1;
    if (close < 0) continue;
    const open = runs[k];
    const end = runs[close];
    if (!open || !end) continue;
    const stop = end.start + end.len;
    out += line.slice(last, open.start) + ' '.repeat(stop - open.start);
    last = stop;
    k = close;
  }
  return out + line.slice(last);
}

// ---- Heading, slug, mục lục ---------------------------------------------------------------------

export interface LessonHeading {
  depth: 1 | 2 | 3 | 4 | 5 | 6;
  /** Chữ thuần (đã bỏ cú pháp Markdown inline). */
  text: string;
  slug: string;
  /** Chỉ số dòng trong thân bài (từ 0). */
  index: number;
}

export interface TocEntry {
  depth: 2 | 3;
  text: string;
  slug: string;
}

// Regex quét thân bài phải chạy tuyến tính (thân bài tới 500k ký tự, người dán có thể cố ý):
// lớp ký tự bên trong loại luôn ký tự mở (`[`, `<`, dấu nhấn mạnh) để một lần thử thất bại dừng ở
// điểm bắt đầu kế tiếp thay vì quét tới cuối chuỗi rồi quay lui (bậc hai). Có test thời gian.
const MD_IMAGE_RE = /!\[([^[\]]*)\]\([^)[]*\)/g;
const MD_LINK_RE = /\[([^[\]]*)\]\([^)[]*\)/g;
const MD_IMAGE_OR_LINK_RE = /!?\[([^[\]]*)\]\([^)[]*\)/g;
const MD_REF_LINK_RE = /\[([^[\]]*)\]\[[^[\]]*\]/g;

/** Chữ thuần của heading: bỏ ảnh (giữ alt), link (giữ chữ), code, nhấn mạnh, thẻ HTML, dấu escape. */
export function headingText(raw: string): string {
  return raw
    .replace(MD_IMAGE_RE, '$1')
    .replace(MD_LINK_RE, '$1')
    .replace(MD_REF_LINK_RE, '$1')
    .replace(/<\/?[A-Za-z][A-Za-z0-9-]*(?=[\s/>])[^<>]*>/g, '')
    .replace(/`+([^`]*)`+/g, '$1')
    .replace(/(\*\*|__|~~)(.+?)\1/g, '$2')
    .replace(/(^|[^\p{L}\p{N}])\*(?=\S)([^*]+?)(?<=\S)\*(?![\p{L}\p{N}])/gu, '$1$2')
    .replace(/(^|[^\p{L}\p{N}])_(?=\S)([^_]+?)(?<=\S)_(?![\p{L}\p{N}])/gu, '$1$2')
    .replace(/\\([!-/:-@[-`{-~])/g, '$1')
    .replace(ENTITY_RE, decodeEntity)
    .replace(/\s+/g, ' ')
    .trim();
}

// Thực thể HTML trong heading: trình hiển thị giải mã ("A &amp; B" → "A & B"), mục lục cũng phải
// vậy. Đủ dạng số và các tên hay gặp; tên lạ giữ nguyên.
const ENTITY_RE = /&(#[0-9]{1,7}|#[xX][0-9a-fA-F]{1,6}|[a-zA-Z][a-zA-Z0-9]{1,31});/g;
const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: '\u00a0',
  ndash: '–',
  mdash: '—',
  hellip: '…',
  laquo: '«',
  raquo: '»',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
  copy: '©',
  reg: '®',
  times: '×',
  divide: '÷',
  deg: '°',
  middot: '·',
  rarr: '→',
  larr: '←',
  harr: '↔',
  rArr: '⇒',
  hArr: '⇔',
  le: '≤',
  ge: '≥',
  ne: '≠',
};

function decodeEntity(match: string, body: string): string {
  if (body[0] !== '#') return NAMED_ENTITIES[body] ?? match;
  const code =
    body[1] === 'x' || body[1] === 'X' ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
  // CommonMark: 0 và ngoài phạm vi Unicode / nửa cặp → U+FFFD.
  if (code === 0 || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)) return '\ufffd';
  return String.fromCodePoint(code);
}

/**
 * Slugger có trạng thái (đánh số trùng theo thứ tự gọi). Gọi một lần cho mỗi heading của tài liệu,
 * theo thứ tự xuất hiện.
 */
export function createSlugger(): (text: string) => string {
  const used = new Map<string, number>();
  const taken = new Set<string>();
  return (text: string) => {
    const base = slugify(text, SVLF_LIMITS.slug) || 'muc';
    let slug = base;
    let n = used.get(base) ?? 0;
    while (taken.has(slug)) {
      n += 1;
      slug = `${base}-${n}`;
    }
    used.set(base, n);
    taken.add(slug);
    return slug;
  };
}

const ATX_OPEN_RE = /^ {0,3}(#{1,6})(?=[ \t]|$)/;

const isSpaceOrTab = (c: string | undefined) => c === ' ' || c === '\t';

/**
 * Heading ATX: `#`…`######` + khoảng trắng + chữ, bỏ chuỗi `#` đóng ở cuối (đứng sau khoảng
 * trắng). Cắt bằng vòng lặp thay cho regex `(.*?)…[ \t]*$` (bậc hai trên dòng nhiều khoảng trắng).
 */
function atxHeading(line: string): { depth: number; raw: string } | null {
  const m = ATX_OPEN_RE.exec(line);
  if (!m) return null;
  const from = m[0].length;
  let end = line.length;
  while (end > from && isSpaceOrTab(line[end - 1])) end--;
  let k = end;
  while (k > from && line[k - 1] === '#') k--;
  if (k < end && (k === from || isSpaceOrTab(line[k - 1]))) {
    end = k;
    while (end > from && isSpaceOrTab(line[end - 1])) end--;
  }
  let start = from;
  while (start < end && isSpaceOrTab(line[start])) start++;
  return { depth: (m[1] ?? '#').length, raw: line.slice(start, end) };
}
const SETEXT_RE = /^ {0,3}(=+|-+)[ \t]*$/;
const NOT_PARAGRAPH_RE = /^\s*(?:[-*+][ \t]|\d+[.)][ \t]|>|#{1,6}(?:\s|$)|\||<|\$\$)/;

// Khối HTML của CommonMark (§4.6): dòng bên trong là HTML thô, không phải heading Markdown.
const HTML_BLOCK_TAGS = new Set(
  (
    'address article aside base basefont blockquote body caption center col colgroup dd details ' +
    'dialog dir div dl dt fieldset figcaption figure footer form frame frameset h1 h2 h3 h4 h5 h6 ' +
    'head header hr html iframe legend li link main menu menuitem nav noframes ol optgroup option ' +
    'p param search section summary table tbody td tfoot th thead title tr track ul'
  ).split(' '),
);
const HTML_RAW_OPEN_RE = /^ {0,3}<(pre|script|style|textarea)(?=[\s>]|$)/i;
const HTML_BLOCK_TAG_RE = /^ {0,3}<\/?([a-zA-Z][a-zA-Z0-9-]*)(?=[\s>]|\/>|$)/;
// Kiểu 7: một thẻ mở / đóng trọn vẹn đứng riêng một dòng (không ngắt được đoạn văn).
const HTML_LONE_TAG_RE =
  /^ {0,3}(?:<[a-zA-Z][a-zA-Z0-9-]*(?:\s+[a-zA-Z_:][a-zA-Z0-9_.:-]*(?:\s*=\s*(?:[^\s"'=<>`]+|'[^']*'|"[^"]*"))?)*\s*\/?>|<\/[a-zA-Z][a-zA-Z0-9-]*\s*>)[ \t]*$/;

type HtmlBlockEnd = 'blank' | RegExp;

/** Dòng mở khối HTML → điều kiện kết thúc; null = không mở. */
function htmlBlockStart(text: string, inParagraph: boolean): HtmlBlockEnd | null {
  if (!/^ {0,3}</.test(text)) return null;
  if (HTML_RAW_OPEN_RE.test(text)) return /<\/(?:pre|script|style|textarea)>/i;
  if (/^ {0,3}<!--/.test(text)) return /-->/;
  if (/^ {0,3}<\?/.test(text)) return /\?>/;
  if (/^ {0,3}<![A-Za-z]/.test(text)) return />/;
  if (/^ {0,3}<!\[CDATA\[/.test(text)) return /\]\]>/;
  const tag = HTML_BLOCK_TAG_RE.exec(text)?.[1]?.toLowerCase();
  if (tag && HTML_BLOCK_TAGS.has(tag)) return 'blank';
  if (!inParagraph && HTML_LONE_TAG_RE.test(text)) return 'blank';
  return null;
}

/** Mọi heading (ATX và setext, ngoài code fence) theo thứ tự, kèm slug. */
export function listHeadings(body: string): LessonHeading[] {
  const lines = scanLines(body);
  const quizLines = quizBlockLines(scanQuizBlocks(body));
  const slug = createSlugger();
  const out: LessonHeading[] = [];
  // Các dòng đoạn văn liền nhau ngay trước dòng hiện tại (cho heading setext).
  let para: ScannedLine[] = [];
  // Đang trong khối HTML: điều kiện kết thúc.
  let html: HtmlBlockEnd | null = null;
  for (const line of lines) {
    // Dòng của khối `:::quiz` không phải văn bản Markdown (trình đọc thay bằng câu hỏi).
    if (line.kind !== 'text' || quizLines.has(line.index)) {
      para = [];
      html = null;
      continue;
    }
    if (html === null) {
      html = htmlBlockStart(line.text, para.length > 0);
      if (html !== null) para = [];
    }
    if (html !== null) {
      if (html === 'blank') {
        if (line.text.trim() === '') html = null;
      } else if (html.test(line.text)) {
        html = null;
      }
      continue;
    }
    const atx = atxHeading(line.text);
    if (atx) {
      const text = headingText(atx.raw);
      const depth = atx.depth as LessonHeading['depth'];
      out.push({ depth, text, slug: slug(text), index: line.index });
      para = [];
      continue;
    }
    const setext = SETEXT_RE.exec(line.text);
    if (setext && para.length > 0) {
      const text = headingText(para.map((p) => p.text.trim()).join(' '));
      const depth = (setext[1] ?? '=').startsWith('=') ? 1 : 2;
      out.push({ depth, text, slug: slug(text), index: para[0]?.index ?? line.index });
      para = [];
      continue;
    }
    if (line.text.trim() === '' || NOT_PARAGRAPH_RE.test(line.text) || setext) para = [];
    else para.push(line);
  }
  return out;
}

/** Chỉ số các dòng thuộc khối `:::quiz`. */
function quizBlockLines(blocks: readonly QuizBlock[]): Set<number> {
  const out = new Set<number>();
  for (const b of blocks) for (let i = b.start; i < b.end; i++) out.add(i);
  return out;
}

/** Mục lục: heading cấp 2 (mục chính) và 3 (mục con), bỏ heading rỗng, tối đa 1000 mục. */
export function computeToc(body: string): TocEntry[] {
  const out: TocEntry[] = [];
  for (const h of listHeadings(body)) {
    if ((h.depth !== 2 && h.depth !== 3) || h.text === '') continue;
    if (out.length >= SVLF_LIMITS.tocEntries) break;
    // Cắt theo code point (khớp char_length của server); cắt theo UTF-16 có thể để lại nửa cặp
    // surrogate của emoji, JSON gửi lên thành "\ud83d" và Postgres từ chối cả lần lưu.
    const text = Array.from(h.text).slice(0, SVLF_LIMITS.tocText).join('').trim();
    out.push({ depth: h.depth, text, slug: h.slug });
  }
  return out;
}

// ---- Thời gian đọc ---------------------------------------------------------------------------

/** Phút đọc ước tính: số chữ (kể cả trong code) / 200, làm tròn lên; thân bài rỗng = 0. */
export function readingMinutes(body: string): number {
  // Khối `:::quiz` không tính (JSON của câu viết thẳng làm phồng số chữ).
  const blocks = scanQuizBlocks(body);
  const lines = blocks.length > 0 ? quizBlockLines(blocks) : null;
  const prose = lines
    ? body
        .split('\n')
        .filter((_, i) => !lines.has(i))
        .join('\n')
    : body;
  const text = prose
    .replace(MD_IMAGE_OR_LINK_RE, '$1')
    .replace(/<\/?[A-Za-z][^<>]*>/g, ' ')
    .replace(/https?:\/\/\S+/g, ' ');
  const words = text.match(/[\p{L}\p{N}]+/gu)?.length ?? 0;
  if (words === 0) return 0;
  return Math.min(SVLF_LIMITS.readingMinutes, Math.max(1, Math.ceil(words / WORDS_PER_MINUTE)));
}

// ---- Tham chiếu asset: ---------------------------------------------------------------------------

// Khớp assetRefs của warnings.ts và markdown_asset_refs ở 009 (bỏ dấu câu dính cuối).
// Ký tự đứng trước `asset:` so theo ASCII (\w của Postgres gồm cả chữ Unicode, của JS thì không).
const ASSET_REF_RE = /(?<![A-Za-z0-9_-])asset:([^\s()"'<>[\]]+)/g;
const TRAILING_PUNCT_RE = /[.,;:!?]+$/;

interface AssetRefMatch {
  name: string;
  index: number;
}

function assetMatches(body: string): AssetRefMatch[] {
  const out: AssetRefMatch[] = [];
  for (const line of scanLines(body)) {
    if (line.kind !== 'text') continue;
    for (const m of stripInlineCode(line.text).matchAll(ASSET_REF_RE)) {
      const name = (m[1] ?? '').replace(TRAILING_PUNCT_RE, '');
      if (name !== '') out.push({ name, index: line.index });
    }
  }
  return out;
}

/**
 * Tên sau `asset:` (không trùng, theo thứ tự xuất hiện), bỏ qua code fence và code inline.
 * (get_lesson ở server không bỏ code nên có thể trả thừa vài asset, vô hại.)
 */
export function extractAssetRefs(body: string): string[] {
  return [...new Set(assetMatches(body).map((m) => m.name))];
}

export interface ReplaceAssetOptions {
  /**
   * true (mặc định): `asset:cu` → `asset:<giá trị>` (đổi tên). false: thay cả `asset:cu` bằng
   * nguyên giá trị (ví dụ URL đã ký để xem trước).
   */
  keepPrefix?: boolean;
}

/** Thay tham chiếu `asset:<tên>` theo bảng `map` (tên → tên mới / URL); bỏ qua code. */
export function replaceAssetRefs(
  body: string,
  map: ReadonlyMap<string, string> | Readonly<Record<string, string>>,
  options: ReplaceAssetOptions = {},
): string {
  const get = (k: string) =>
    map instanceof Map
      ? (map as ReadonlyMap<string, string>).get(k)
      : Object.hasOwn(map, k)
        ? (map as Readonly<Record<string, string>>)[k]
        : undefined;
  const keep = options.keepPrefix ?? true;
  const lines = scanLines(body);
  return lines
    .map((line) => {
      if (line.kind !== 'text') return line.text;
      const masked = stripInlineCode(line.text);
      let out = '';
      let last = 0;
      for (const m of masked.matchAll(ASSET_REF_RE)) {
        const full = m[1] ?? '';
        const name = full.replace(TRAILING_PUNCT_RE, '');
        const next = name === '' ? undefined : get(name);
        if (next === undefined) continue;
        const start = m.index ?? 0;
        out += line.text.slice(last, start) + (keep ? `asset:${next}` : next);
        last = start + 'asset:'.length + name.length;
      }
      return out + line.text.slice(last);
    })
    .join('\n');
}

/** Các khối ```mermaid (để trình xem trước thử dựng, cảnh báo nếu hỏng). */
export function mermaidBlocks(body: string): { code: string; index: number }[] {
  const out: { code: string; index: number }[] = [];
  let cur: { lines: string[]; index: number } | null = null;
  for (const line of scanLines(body)) {
    if (line.kind === 'fence-open' && line.lang === 'mermaid')
      cur = { lines: [], index: line.index };
    else if (line.kind === 'code' && cur) cur.lines.push(line.text);
    else if (line.kind === 'fence-close' && cur) {
      out.push({ code: cur.lines.join('\n'), index: cur.index });
      cur = null;
    }
  }
  if (cur) out.push({ code: cur.lines.join('\n'), index: cur.index });
  return out;
}

// ---- Cảnh báo thân bài --------------------------------------------------------------------------

export interface SvlfWarningOptions {
  /** Tên asset đã có trong không gian; không truyền thì bỏ qua W_MISSING_ASSET. */
  assets?: Iterable<string>;
  /** Số dòng của dòng đầu thân bài trong văn bản gốc (mặc định 1). */
  firstLine?: number;
}

const HTML_TAG_RE = /<\/?([A-Za-z][A-Za-z0-9-]*)(?=[\s/>])[^<>]*>/g;

/** Cảnh báo của thân bài (07 §2.4), trừ Mermaid (thử dựng lúc xem trước, xem `mermaidBlocks`). */
export function collectSvlfWarnings(body: string, options: SvlfWarningOptions = {}): SvlfIssue[] {
  const first = options.firstLine ?? 1;
  const out: SvlfIssue[] = [];
  const warn = (code: SvlfWarningCode, index: number | null, params?: IssueParams) => {
    const issue: SvlfIssue = { code, path: 'body', line: index === null ? null : first + index };
    if (params) issue.params = params;
    out.push(issue);
  };

  if (body.length > SVLF_LIMITS.largeBody) {
    warn('W_LARGE', null, { length: body.length, max: SVLF_LIMITS.largeBody });
  }

  // Heading: `# ` trong thân bài, nhảy cấp (cấp 1 là tiêu đề nên heading đầu tiên nên là ##).
  const headings = listHeadings(body);
  let prev = 1;
  let tocCount = 0;
  for (const h of headings) {
    if (h.depth === 1) warn('W_H1', h.index);
    else if (h.depth > prev + 1)
      warn('W_HEADING_SKIP', h.index, { depth: h.depth, previous: prev });
    prev = h.depth;
    if ((h.depth === 2 || h.depth === 3) && h.text !== '') tocCount++;
  }
  if (tocCount > SVLF_LIMITS.tocEntries) {
    warn('W_TOC_LIMIT', null, { count: tocCount, max: SVLF_LIMITS.tocEntries });
  }

  // Code fence không có tên ngôn ngữ; thẻ HTML sẽ bị lọc.
  const htmlSeen = new Set<string>();
  let inMath = false;
  for (const line of scanLines(body)) {
    if (line.kind === 'fence-open') {
      if (line.lang === '') warn('W_CODE_LANG', line.index);
      continue;
    }
    if (line.kind !== 'text') continue;
    if (line.text.trim() === '$$') {
      inMath = !inMath;
      continue;
    }
    if (inMath) continue;
    const masked = stripInlineCode(line.text).replace(/\$\$[^$]*\$\$|\$[^$\n]+\$/g, ' ');
    for (const m of masked.matchAll(HTML_TAG_RE)) {
      const tag = (m[1] ?? '').toLowerCase();
      if ((SVLF_ALLOWED_HTML as readonly string[]).includes(tag) || htmlSeen.has(tag)) continue;
      htmlSeen.add(tag);
      warn('W_HTML', line.index, { tag });
    }
  }

  // Asset: tên sai dạng (không upload được với tên đó), chưa có trong không gian.
  const known = options.assets ? new Set(options.assets) : null;
  const seen = new Set<string>();
  for (const ref of assetMatches(body)) {
    if (seen.has(ref.name)) continue;
    seen.add(ref.name);
    if (!ASSET_NAME_RE.test(ref.name) || ref.name.length > SVLF_LIMITS.assetName) {
      warn('W_ASSET_NAME', ref.index, { name: ref.name });
    }
    if (known && !known.has(ref.name)) warn('W_MISSING_ASSET', ref.index, { name: ref.name });
  }

  out.push(...quizBlockWarnings(scanQuizBlocks(body), first));
  return out;
}

/** Số lỗi tối đa báo cho một câu inline (câu hỏng nặng không làm ngập danh sách). */
const MAX_QUESTION_ISSUES = 5;

/** Cảnh báo của các khối `:::quiz` (cú pháp, số tham chiếu, JSON, schema câu hỏi SVQF). */
function quizBlockWarnings(blocks: readonly QuizBlock[], first: number): SvlfIssue[] {
  const out: SvlfIssue[] = [];
  const push = (code: SvlfWarningCode, index: number, params?: IssueParams) => {
    const issue: SvlfIssue = { code, path: 'body', line: first + index };
    if (params) issue.params = params;
    out.push(issue);
  };
  for (const block of blocks) {
    if (block.kind === 'error') {
      if (block.error === 'refs_limit')
        push('W_QUIZ_REFS', block.start, { max: QUIZ_EMBED_MAX_REFS });
      else {
        // detail: tham chiếu / thuộc tính sai đúng như người soạn viết (để biết sửa chỗ nào).
        const detail = block.detail?.trim();
        push(
          'W_QUIZ_SYNTAX',
          block.start,
          detail ? { reason: block.error, detail } : { reason: block.error },
        );
      }
      continue;
    }
    if (block.kind !== 'inline') continue;
    const res = parseInlineQuestion(block.json);
    if (!res.ok && res.kind === 'json') {
      push('W_QUIZ_JSON', res.line === null ? block.start : block.jsonStart + res.line);
      continue;
    }
    // JSON đọc được: dấu \ LaTeX viết một lần (công thức hỏng lặng lẽ), phương án còn tiền tố "A.".
    for (const lint of lintInlineQuestion(block.json, res.ok ? res.question : null)) {
      if (lint.kind === 'escape') {
        push('W_QUIZ_ESCAPE', block.jsonStart + lint.line, { seq: lint.seq });
      } else push('W_QUIZ_PREFIX', block.jsonStart + lint.line);
    }
    if (res.ok) continue;
    for (const iss of res.issues.slice(0, MAX_QUESTION_ISSUES)) {
      push('W_QUIZ_QUESTION', iss.line === null ? block.start : block.jsonStart + iss.line, {
        ...iss.params,
        field: iss.path,
        code: iss.code,
      });
    }
  }
  return out;
}

// ---- Front matter: schema zod ------------------------------------------------------------------

const LIMIT = { error: 'E_LIMIT' } as const;
const toStr = (v: unknown) => (typeof v === 'number' || typeof v === 'boolean' ? String(v) : v);

export const svlfFrontMatterSchema = z.object({
  format: z.literal(SVLF_FORMAT, { error: 'E_FORMAT' }),
  version: z.preprocess(
    (v) => (typeof v === 'string' && /^\s*\d+\s*$/.test(v) ? Number(v) : v),
    z.literal(SVLF_SUPPORTED_VERSIONS, { error: 'E_FORMAT' }),
  ),
  title: z.preprocess(
    toStr,
    z
      .string({ error: 'E_REQUIRED' })
      .trim()
      .min(1, { error: 'E_REQUIRED' })
      .max(SVLF_LIMITS.title, LIMIT),
  ),
  summary: z
    .preprocess(toStr, z.string({ error: 'E_INVALID' }).trim().max(SVLF_LIMITS.summary, LIMIT))
    .nullish(),
  tags: z
    .preprocess(
      (v) => (typeof v === 'string' ? (v.trim() === '' ? [] : [v]) : v),
      z
        .array(
          z.preprocess(
            toStr,
            z
              .string({ error: 'E_INVALID' })
              .trim()
              .min(1, { error: 'E_INVALID' })
              .max(SVLF_LIMITS.tag, LIMIT),
          ),
          { error: 'E_INVALID' },
        )
        .max(SVLF_LIMITS.tags, LIMIT),
    )
    .nullish(),
  layout: z.enum(SVLF_LAYOUTS, { error: 'E_INVALID' }).nullish(),
});

export interface SvlfFrontMatter {
  format: typeof SVLF_FORMAT;
  version: SvlfVersion;
  title: string;
  summary: string | null;
  tags: string[];
  layout: SvlfLayout;
}

export interface SvlfDocument {
  frontMatter: SvlfFrontMatter;
  /** Thân bài (không có front matter), đã bỏ dòng trống đầu và khoảng trắng cuối. */
  body: string;
}

export interface SvlfParseResult {
  /** Văn bản đã chuẩn hoá (NFC, `\n`); số dòng trong lỗi tính trên chuỗi này. */
  text: string;
  /** null khi có lỗi. */
  data: SvlfDocument | null;
  errors: SvlfIssue[];
  warnings: SvlfIssue[];
  toc: TocEntry[];
  readingMinutes: number;
  assetRefs: string[];
}

function issueParams(iss: z.core.$ZodIssue): IssueParams | undefined {
  if (iss.code === 'too_big') return { max: Number(iss.maximum) };
  if (iss.code === 'too_small') return { min: Number(iss.minimum) };
  if (iss.code === 'invalid_value') return { expected: iss.values.map((v) => String(v)).join('|') };
  return undefined;
}

function dedupe(tags: readonly string[]): string[] {
  return [...new Set(tags.map((t) => t.trim()))];
}

/**
 * Kiểm một tài liệu SVLF (văn bản bắt đầu bằng `---`). Câu trả lời chat có khối ```markdown thì
 * dùng `parseLessonInput`.
 */
export function parseSvlf(
  input: string,
  options: Omit<SvlfWarningOptions, 'firstLine'> = {},
): SvlfParseResult {
  const text = normalizeText(input);
  const result: SvlfParseResult = {
    text,
    data: null,
    errors: [],
    warnings: [],
    toc: [],
    readingMinutes: 0,
    assetRefs: [],
  };
  const fail = (
    code: SvlfErrorCode,
    path: string,
    line: number | null,
    extra: Partial<SvlfIssue> = {},
  ) => {
    result.errors.push({ code, path, line, ...extra });
    return result;
  };

  const lines = text.split('\n');
  if ((lines[0] ?? '').trim() !== '---') return fail('E_FRONT_MATTER', 'frontMatter', 1);
  let end = -1;
  for (let i = 1; i < lines.length; i++) {
    const l = (lines[i] ?? '').trim();
    if (l === '---' || l === '...') {
      end = i;
      break;
    }
  }
  if (end === -1) {
    return fail('E_YAML', 'frontMatter', 1, { detail: 'unterminated front matter' });
  }

  const yaml = parseFrontMatterYaml(lines.slice(1, end).join('\n'), 2);
  if (!yaml.ok) return fail('E_YAML', 'frontMatter', yaml.line, { detail: yaml.message });

  // Thân bài: sau dòng `---` đóng, bỏ dòng trống đầu.
  let bodyStart = end + 1;
  while (bodyStart < lines.length && (lines[bodyStart] ?? '').trim() === '') bodyStart++;
  const body = lines.slice(bodyStart).join('\n').trimEnd();
  const firstLine = bodyStart + 1;

  for (const key of yaml.value.keys()) {
    if (!(SVLF_KEYS as readonly string[]).includes(key)) {
      result.warnings.push({
        code: 'W_UNKNOWN_KEY',
        path: `frontMatter.${key}`,
        line: yaml.lines.get(key) ?? null,
        params: { key },
      });
    }
  }

  const fm = svlfFrontMatterSchema.safeParse(Object.fromEntries(yaml.value));
  if (!fm.success) {
    for (const iss of fm.error.issues) {
      const segs = iss.path.filter((p): p is string | number => typeof p !== 'symbol');
      const key = typeof segs[0] === 'string' ? segs[0] : '';
      const issue: SvlfIssue = {
        code: isSvlfErrorCode(iss.message) ? iss.message : 'E_INVALID',
        path: pathToString(['frontMatter', ...segs]),
        line: yaml.lines.get(key) ?? null,
      };
      const params = issueParams(iss);
      if (params) issue.params = params;
      result.errors.push(issue);
    }
  }
  if (body.length > SVLF_LIMITS.body) {
    result.errors.push({
      code: 'E_LIMIT',
      path: 'body',
      line: null,
      params: { max: SVLF_LIMITS.body, length: body.length },
    });
  }

  result.warnings.push(...collectSvlfWarnings(body, { ...options, firstLine }));
  // `:::quiz` cần v2: tài liệu v1 vẫn hiện câu hỏi trong trình đọc mới, nhưng nhắc nâng version.
  if (fm.success && fm.data.version < SVLF_QUIZ_VERSION) {
    const firstBlock = scanQuizBlocks(body)[0];
    if (firstBlock) {
      result.warnings.push({
        code: 'W_QUIZ_V1',
        path: 'frontMatter.version',
        line: yaml.lines.get('version') ?? firstLine + firstBlock.start,
        params: { version: SVLF_QUIZ_VERSION },
      });
    }
  }
  result.toc = computeToc(body);
  result.readingMinutes = readingMinutes(body);
  result.assetRefs = extractAssetRefs(body);
  if (fm.success && result.errors.length === 0) {
    result.data = {
      frontMatter: {
        format: SVLF_FORMAT,
        version: fm.data.version,
        title: fm.data.title,
        summary: fm.data.summary ? fm.data.summary : null,
        tags: dedupe(fm.data.tags ?? []),
        layout: fm.data.layout ?? 'flow',
      },
      body,
    };
  }
  return result;
}

// ---- Bóc khối ```markdown từ câu trả lời chat ---------------------------------------------------

const MD_OPEN_RE = /^[ \t]*(`{3,}|~{3,})[ \t]*(markdown|md|svlf)\b[^\n]*$/i;

export interface MarkdownExtractResult {
  /** Văn bản đã chuẩn hoá (NFC, `\n`). */
  text: string;
  /** Các khối tìm được; không có khối nào thì là cả văn bản (từ dòng `---` đầu tiên nếu có). */
  blocks: string[];
  /** Có lấy từ khối ```markdown không. */
  fenced: boolean;
}

/**
 * Bóc SVLF từ câu trả lời của Claude.
 *  - Khối mở bằng ````markdown (≥ 4 backtick) hoặc ~~~markdown: đóng ở fence cùng loại, dài ít nhất
 *    bằng fence mở (đúng chuẩn, khối code ``` bên trong không làm đứt). Mẫu prompt nên yêu cầu dạng này.
 *  - Khối mở bằng đúng ```markdown: khối code ``` bên trong sẽ đóng nhầm, nên lấy tới dòng ```
 *    trơn CUỐI CÙNG của câu trả lời (chỉ một khối).
 *  - Không có khối: lấy từ dòng `---` mở front matter (dòng sau có `format:`) tới hết; không thấy
 *    thì lấy cả văn bản.
 */
export function extractMarkdownBlocks(input: string): MarkdownExtractResult {
  const text = normalizeText(input);
  const lines = text.split('\n');
  const blocks: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const m = MD_OPEN_RE.exec(lines[i] ?? '');
    if (!m) continue;
    const fence = m[1] ?? '```';
    const ch = fence[0];
    let close = -1;
    if (fence === '```') {
      for (let j = lines.length - 1; j > i; j--) {
        if (/^[ \t]*`{3,}[ \t]*$/.test(lines[j] ?? '')) {
          close = j;
          break;
        }
      }
    } else {
      for (let j = i + 1; j < lines.length; j++) {
        const c = /^[ \t]*(`{3,}|~{3,})[ \t]*$/.exec(lines[j] ?? '')?.[1];
        if (c && c[0] === ch && c.length >= fence.length) {
          close = j;
          break;
        }
      }
    }
    const end = close === -1 ? lines.length : close;
    blocks.push(
      lines
        .slice(i + 1, end)
        .join('\n')
        .trim(),
    );
    if (fence === '```' || close === -1) break;
    i = end;
  }
  if (blocks.length > 0) return { text, blocks, fenced: true };

  for (let i = 0; i < lines.length; i++) {
    if ((lines[i] ?? '').trim() !== '---') continue;
    const next = lines.slice(i + 1, i + 6).some((l) => /^format[ \t]*:/.test(l));
    if (next) return { text, blocks: [lines.slice(i).join('\n').trim()], fenced: false };
  }
  return { text, blocks: [text], fenced: false };
}

/** Câu trả lời chat → khối SVLF đầu tiên → kết quả kiểm. */
export function parseLessonInput(
  input: string,
  options: Omit<SvlfWarningOptions, 'firstLine'> = {},
): SvlfParseResult & { fenced: boolean } {
  const ex = extractMarkdownBlocks(input);
  return { ...parseSvlf(ex.blocks[0] ?? '', options), fenced: ex.fenced };
}

// ---- Xuất và chuyển sang payload lưu -------------------------------------------------------------

/**
 * SVLF đầy đủ (front matter + thân bài), để tải về / sửa ngoài rồi dán lại. Luôn ghi version mới nhất
 * (SVLF_VERSION, 07 §3); thân bài có khối `:::quiz` thì ít nhất SVLF_QUIZ_VERSION (dán lại không bị
 * W_QUIZ_V1).
 */
export function serializeSvlf(doc: SvlfDocument): string {
  const fm = doc.frontMatter;
  const needs = scanQuizBlocks(doc.body).length > 0 ? SVLF_QUIZ_VERSION : SVLF_VERSION;
  const version = Math.max(fm.version, needs);
  const out = [
    '---',
    `format: ${SVLF_FORMAT}`,
    `version: ${version}`,
    `title: ${yamlScalar(fm.title)}`,
  ];
  if (fm.summary) out.push(`summary: ${yamlScalar(fm.summary)}`);
  if (fm.tags.length > 0) out.push(`tags: [${fm.tags.map(yamlScalar).join(', ')}]`);
  if (fm.layout !== 'flow') out.push(`layout: ${fm.layout}`);
  out.push('---', '');
  return `${out.join('\n')}\n${doc.body}\n`;
}

/** Payload cho RPC save_lesson (009): thân bài kèm toc + reading_minutes tính lại. */
export interface LessonSavePayload {
  body_md: string;
  toc: TocEntry[];
  reading_minutes: number;
  layout: SvlfLayout;
  tags: string[];
  title: string;
  summary: string | null;
}

export function svlfToLessonPayload(doc: SvlfDocument): LessonSavePayload {
  return {
    body_md: doc.body,
    toc: computeToc(doc.body),
    reading_minutes: readingMinutes(doc.body),
    layout: doc.frontMatter.layout,
    tags: doc.frontMatter.tags,
    title: doc.frontMatter.title,
    summary: doc.frontMatter.summary,
  };
}
