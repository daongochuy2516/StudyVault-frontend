// Bóc JSON từ văn bản dán vào (câu trả lời của Claude). Đặc tả: 07-content-formats.md §1.6.
import JSON5 from 'json5';
import type { FormatIssue } from './issues';

export interface JsonContextLine {
  /** Số dòng (từ 1) trong văn bản đã chuẩn hoá. */
  line: number;
  text: string;
  /** Cột (từ 1) của ký tự đầu tiên trong `text`; > 1 khi dòng dài bị cắt bớt. */
  startColumn: number;
}

export interface JsonIssue extends FormatIssue {
  code: 'E_JSON';
  /** Dòng / cột (từ 1) trong văn bản đã chuẩn hoá (`ExtractResult.text`). */
  line: number;
  column: number;
  /** Dòng lỗi cùng tối đa 2 dòng trước và 2 dòng sau. */
  context: JsonContextLine[];
}

export interface ExtractResult {
  /** Văn bản đã chuẩn hoá; dòng/cột trong lỗi tính trên chuỗi này. */
  text: string;
  /** Mỗi lô một giá trị đã parse, theo thứ tự xuất hiện. Lô hỏng bị bỏ (có lỗi tương ứng). */
  batches: unknown[];
  errors: JsonIssue[];
}

/** Bỏ BOM, khoảng trắng đầu/cuối, `\r\n` → `\n`, chuẩn hoá Unicode NFC. */
export function normalizeText(text: string): string {
  return text
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .normalize('NFC')
    .trim();
}

interface Chunk {
  source: string;
  /** Vị trí bắt đầu của `source` trong văn bản đã chuẩn hoá. */
  offset: number;
}

// Rào ``` hoặc ~~~ (≥ 3 ký tự, như CommonMark); rào đóng cùng ký tự, dài ít nhất bằng rào mở.
const FENCE_OPEN = /^[ \t]*(`{3,}|~{3,})[ \t]*([\w-]*)[^\n`]*$/;
const FENCE_CLOSE = /^[ \t]*(`{3,}|~{3,})[ \t]*$/;
const JSON_LANGS = new Set(['', 'json', 'json5', 'jsonc']);

/** Mọi khối ```json / ``` (khối không ghi ngôn ngữ phải bắt đầu bằng `{` hoặc `[`). Khối chưa đóng lấy tới hết. */
function fencedChunks(text: string): Chunk[] {
  const lines = text.split('\n');
  const chunks: Chunk[] = [];
  let pos = 0;
  let open: { fence: string; lang: string; start: number } | null = null;
  for (const line of lines) {
    const lineEnd = pos + line.length;
    if (open === null) {
      const m = FENCE_OPEN.exec(line);
      if (m) {
        open = {
          fence: m[1] ?? '```',
          lang: (m[2] ?? '').toLowerCase(),
          start: Math.min(lineEnd + 1, text.length),
        };
      }
    } else {
      const fence = FENCE_CLOSE.exec(line)?.[1];
      if (fence && fence[0] === open.fence[0] && fence.length >= open.fence.length) {
        pushChunk(chunks, text, open.lang, open.start, pos);
        open = null;
      }
    }
    pos = lineEnd + 1;
  }
  if (open !== null) pushChunk(chunks, text, open.lang, open.start, text.length);
  return chunks;
}

function pushChunk(chunks: Chunk[], text: string, lang: string, start: number, end: number) {
  if (!JSON_LANGS.has(lang)) return;
  const source = text.slice(start, Math.max(start, end));
  const trimmed = source.trimStart();
  if (trimmed === '') return;
  if (lang === '' && !/^[{[]/.test(trimmed)) return;
  chunks.push({ source, offset: start });
}

/**
 * Từ `{` đầu tiên tới `}` khớp với nó (bỏ qua ngoặc trong chuỗi và chú thích JSON5).
 * Không cân bằng thì lấy tới `}` cuối cùng để vẫn báo được lỗi có vị trí.
 */
function braceChunk(text: string): Chunk | null {
  const start = text.indexOf('{');
  if (start === -1) return null;
  let depth = 0;
  let quote: string | null = null;
  for (let i = start; i < text.length; i++) {
    const c = text[i];
    if (quote !== null) {
      if (c === '\\') i++;
      else if (c === quote) quote = null;
      continue;
    }
    if (c === '"' || c === "'") quote = c;
    else if (c === '/' && text[i + 1] === '/') {
      const nl = text.indexOf('\n', i);
      i = nl === -1 ? text.length : nl;
    } else if (c === '/' && text[i + 1] === '*') {
      const close = text.indexOf('*/', i + 2);
      i = close === -1 ? text.length : close + 1;
    } else if (c === '{') depth++;
    else if (c === '}') {
      depth--;
      if (depth === 0) return { source: text.slice(start, i + 1), offset: start };
    }
  }
  const last = text.lastIndexOf('}');
  return { source: text.slice(start, last > start ? last + 1 : text.length), offset: start };
}

interface ParseFailure {
  /** Dòng/cột (từ 1) trong `source`. */
  line: number;
  column: number;
  message: string;
}

/** `JSON.parse`, lỗi thì `JSON5.parse` (dấu phẩy thừa, chú thích, nháy đơn, khoá không nháy). */
export function parseJsonLenient(
  source: string,
): { ok: true; value: unknown } | { ok: false; error: ParseFailure } {
  try {
    return { ok: true, value: JSON.parse(source) as unknown };
  } catch {
    // thử JSON5
  }
  try {
    return { ok: true, value: JSON5.parse(source) as unknown };
  } catch (e) {
    const err = e as { message?: unknown; lineNumber?: unknown; columnNumber?: unknown };
    return {
      ok: false,
      error: {
        line: typeof err.lineNumber === 'number' ? err.lineNumber : 1,
        column: typeof err.columnNumber === 'number' ? err.columnNumber : 1,
        message: typeof err.message === 'string' ? err.message : String(e),
      },
    };
  }
}

const CONTEXT_WIDTH = 160;

function contextLines(text: string, line: number, column: number): JsonContextLine[] {
  const lines = text.split('\n');
  const out: JsonContextLine[] = [];
  for (let n = Math.max(1, line - 2); n <= Math.min(lines.length, line + 2); n++) {
    const full = lines[n - 1] ?? '';
    let startColumn = 1;
    if (full.length > CONTEXT_WIDTH && n === line) {
      startColumn = Math.max(1, column - CONTEXT_WIDTH / 2);
    }
    out.push({
      line: n,
      text: full.slice(startColumn - 1, startColumn - 1 + CONTEXT_WIDTH),
      startColumn,
    });
  }
  return out;
}

/** Đổi dòng/cột trong đoạn bắt đầu ở `offset` sang dòng/cột trong cả văn bản. */
export function absolutePosition(text: string, offset: number, line: number, column: number) {
  const before = text.slice(0, offset);
  const lineBreaks = before.split('\n').length - 1;
  const startCol = offset - (before.lastIndexOf('\n') + 1) + 1;
  return { line: lineBreaks + line, column: line === 1 ? startCol + column - 1 : column };
}

export function makeJsonIssue(
  text: string,
  batch: number | null,
  line: number,
  column: number,
  detail: string,
): JsonIssue {
  return {
    code: 'E_JSON',
    path: '',
    batch,
    params: { line, column },
    detail,
    line,
    column,
    context: contextLines(text, line, column),
  };
}

export function extractJson(input: string): ExtractResult {
  const text = normalizeText(input);
  const fenced = fencedChunks(text);
  const brace = fenced.length === 0 ? braceChunk(text) : null;
  const chunks = fenced.length > 0 ? fenced : brace ? [brace] : [];
  if (chunks.length === 0) {
    const issue = makeJsonIssue(text, null, 1, 1, 'No JSON object found');
    return { text, batches: [], errors: [issue] };
  }
  const batches: unknown[] = [];
  const errors: JsonIssue[] = [];
  chunks.forEach((chunk, i) => {
    const res = parseJsonLenient(chunk.source);
    if (res.ok) {
      batches.push(res.value);
      return;
    }
    const pos = absolutePosition(text, chunk.offset, res.error.line, res.error.column);
    errors.push(makeJsonIssue(text, i, pos.line, pos.column, res.error.message));
  });
  return { text, batches, errors };
}
