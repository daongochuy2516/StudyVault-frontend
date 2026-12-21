// Khối `:::quiz` của SVLF v2 (P6-16, 07 §2.7, D-46): quét thân bài theo dòng, biết code fence, tìm
// các khối câu hỏi nhúng. Module nhẹ (không zod / svqf) vì trình hiển thị Markdown cũng dùng để
// chuyển khối thành <sv-quiz>; kiểm câu hỏi inline nằm ở ./quizEmbed.
//
// Hai dạng, dòng mở thụt ≤ 3 dấu cách, có thể nằm trong trích dẫn / callout (`> `):
//   :::quiz item="<slug quiz>" ref="p1/12, p1/13"     → câu của một quiz cùng không gian (một dòng;
//                                                       dòng `:::` ngay sau nếu có thì thuộc khối)
//   :::quiz                                           → một câu SVQF viết thẳng (JSON object),
//   { "stem": "…", "options": […], "answer": "B" }       đóng bằng dòng `:::`
//   :::

/** Số tham chiếu tối đa của một khối (get_embedded_questions ở 020_embeds cũng chặn 50). */
export const QUIZ_EMBED_MAX_REFS = 50;
/** Số ký tự tối đa của JSON một câu inline (đề 5000 + 10 phương án × 2000 + giải thích 10000 có dư). */
export const QUIZ_EMBED_MAX_INLINE = 60_000;
/** Số câu tối đa của một số `number` trong SVQF. */
const MAX_NUMBER = 99999;

/** Khoá phần (bản sao SECTION_KEY_RE của svqf.ts, không import để module này nhẹ). */
const SECTION_KEY_RE = /^[a-z0-9_-]{1,32}$/;

/** Slug mục (khớp check `items.slug` ở 003). */
export const ITEM_SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export interface QuizRef {
  /** Khoá phần (`p1`). */
  section: string;
  /** Số câu trong phần. */
  number: number;
}

export type QuizBlockError =
  /** Thuộc tính lạ / sai cú pháp trên dòng mở. */
  | 'syntax'
  /** Có `ref` mà thiếu `item`, hoặc `item` không phải slug. */
  | 'item'
  /** Thiếu `ref`, hoặc một tham chiếu không có dạng `<phần>/<số>`. */
  | 'ref'
  /** Quá QUIZ_EMBED_MAX_REFS tham chiếu. */
  | 'refs_limit'
  /** Khối inline không có dòng `:::` đóng. */
  | 'unterminated'
  /** Khối inline rỗng. */
  | 'empty'
  /** JSON inline dài quá QUIZ_EMBED_MAX_INLINE. */
  | 'too_large';

interface BlockBase {
  /** Dòng mở (chỉ số trong thân bài, từ 0). */
  start: number;
  /** Dòng sau dòng cuối của khối (loại trừ). */
  end: number;
  /** Tiền tố trích dẫn của dòng mở (`> `, `> > `; '' khi không ở trong trích dẫn). */
  prefix: string;
  /** Khoảng thụt (0–3 dấu cách) sau tiền tố. */
  indent: string;
}

export type QuizBlock =
  | (BlockBase & { kind: 'ref'; item: string; refs: QuizRef[] })
  | (BlockBase & {
      kind: 'inline';
      /** Văn bản JSON bên trong (đã bỏ tiền tố trích dẫn, bỏ khối ```json bọc ngoài nếu có). */
      json: string;
      /** Chỉ số dòng (trong thân bài) của dòng đầu tiên của `json`. */
      jsonStart: number;
    })
  | (BlockBase & { kind: 'error'; error: QuizBlockError; detail?: string });

const OPEN_RE = /^((?: {0,3}>[ \t]?)*)( {0,3}):::quiz(?=[ \t]|$)(.*)$/i;
const FENCE_RE = /^[ \t]*(`{3,}|~{3,})(.*)$/;
const QUOTE_MARK_RE = /^ {0,3}>[ \t]?/;
const QUOTE_PREFIX_RE = /^(?: {0,3}>[ \t]?)*/;
const HEADING_RE = /^ {0,3}#{1,6}(?:[ \t]|$)/;

/** Số dấu `>` của tiền tố trích dẫn. */
function quoteDepth(prefix: string): number {
  return (prefix.match(/>/g) ?? []).length;
}

/** Bỏ đúng `depth` dấu trích dẫn đầu dòng; null nếu dòng không đủ (đã ra khỏi trích dẫn). */
function stripQuotes(line: string, depth: number): string | null {
  let rest = line;
  for (let i = 0; i < depth; i++) {
    const m = QUOTE_MARK_RE.exec(rest);
    if (!m) return null;
    rest = rest.slice(m[0].length);
  }
  return rest;
}

/** `detail` khi lỗi: đoạn sai đúng như người soạn viết (tên thuộc tính / chữ lạ), hiện trong cảnh báo. */
type Attrs = { ok: true; values: Map<string, string> } | { ok: false; detail: string };

/** `item="a" ref='p1/2, p1/3' x=y` → Map; chỉ hiểu `item`, `ref`. */
export function parseQuizAttrs(src: string): Attrs {
  const values = new Map<string, string>();
  let i = 0;
  const n = src.length;
  for (;;) {
    while (i < n && (src[i] === ' ' || src[i] === '\t')) i++;
    if (i >= n) return { ok: true, values };
    const key = /^[A-Za-z][A-Za-z0-9_-]*/.exec(src.slice(i))?.[0];
    if (!key) return { ok: false, detail: src.slice(i, i + 20).trim() };
    i += key.length;
    while (i < n && (src[i] === ' ' || src[i] === '\t')) i++;
    if (src[i] !== '=') return { ok: false, detail: key };
    i++;
    while (i < n && (src[i] === ' ' || src[i] === '\t')) i++;
    let value: string;
    const q = src[i];
    if (q === '"' || q === "'" || q === '“' || q === '”') {
      // Nháy cong (dán từ trình soạn văn bản) coi như nháy thẳng.
      const closers = q === '"' || q === "'" ? [q] : ['“', '”'];
      let j = i + 1;
      while (j < n && !closers.includes(src[j] ?? '')) j++;
      if (j >= n) return { ok: false, detail: `${key}=${src.slice(i, i + 20).trim()}` };
      value = src.slice(i + 1, j);
      i = j + 1;
    } else {
      let j = i;
      while (j < n && src[j] !== ' ' && src[j] !== '\t') j++;
      value = src.slice(i, j);
      i = j;
    }
    const k = key.toLowerCase();
    if (k !== 'item' && k !== 'ref') return { ok: false, detail: key };
    if (values.has(k)) return { ok: false, detail: key };
    values.set(k, value);
  }
}

/**
 * `p1/12, p1/13` → tham chiếu (khoá phần viết thường, bỏ trùng, giữ thứ tự). Lỗi: 'ref' (rỗng / sai
 * dạng) hoặc 'refs_limit'.
 */
export function parseQuizRefList(
  src: string,
): { ok: true; refs: QuizRef[] } | { ok: false; error: 'ref' | 'refs_limit'; detail?: string } {
  const parts = src
    .split(/[,;]/)
    .map((p) => p.trim())
    .filter((p) => p !== '');
  if (parts.length === 0) return { ok: false, error: 'ref' };
  const refs: QuizRef[] = [];
  const seen = new Set<string>();
  for (const part of parts) {
    const m = /^([^/\s]+)\s*\/\s*(\d{1,6})$/.exec(part);
    const section = (m?.[1] ?? '').toLowerCase();
    const number = Number(m?.[2]);
    if (!m || !SECTION_KEY_RE.test(section) || number < 1 || number > MAX_NUMBER) {
      return { ok: false, error: 'ref', detail: part };
    }
    const key = `${section}/${number}`;
    if (seen.has(key)) continue;
    seen.add(key);
    refs.push({ section, number });
  }
  if (refs.length > QUIZ_EMBED_MAX_REFS) return { ok: false, error: 'refs_limit' };
  return { ok: true, refs };
}

/** Tham chiếu → chuỗi chuẩn `p1/12,p1/13` (thuộc tính data-ref). */
export function formatQuizRefs(refs: readonly QuizRef[]): string {
  return refs.map((r) => `${r.section}/${r.number}`).join(',');
}

/** Bỏ khối ```json / ~~~ bọc ngoài JSON inline (AI hay thêm), trả vị trí dòng đầu còn lại. */
function unwrapFence(lines: string[]): { lines: string[]; offset: number } {
  let first = 0;
  let last = lines.length - 1;
  while (first <= last && (lines[first] ?? '').trim() === '') first++;
  while (last >= first && (lines[last] ?? '').trim() === '') last--;
  if (first >= last) return { lines, offset: 0 };
  const open = /^[ \t]*(`{3,}|~{3,})[ \t]*(json5?|jsonc)?[ \t]*$/i.exec(lines[first] ?? '');
  const close = /^[ \t]*(`{3,}|~{3,})[ \t]*$/.exec(lines[last] ?? '');
  if (open && close && open[1]?.[0] === close[1]?.[0]) {
    return { lines: lines.slice(first + 1, last), offset: first + 1 };
  }
  return { lines, offset: 0 };
}

/** Theo dõi cân bằng `{}` / `[]` của JSON qua từng dòng (biết chuỗi, ký tự thoát). */
class JsonExtent {
  /** before: chưa gặp ký tự nào; in: đang trong object; done: object đã đóng; junk: không mở bằng `{`. */
  state: 'before' | 'in' | 'done' | 'junk' = 'before';
  private depth = 0;
  private inString = false;
  private escaped = false;

  /** Đọc thêm một dòng, trả trạng thái mới. */
  feed(line: string): JsonExtent['state'] {
    for (const ch of line) {
      if (this.state === 'done' || this.state === 'junk') return this.state;
      if (this.state === 'before') {
        if (ch === ' ' || ch === '\t') continue;
        if (ch !== '{') {
          this.state = 'junk';
          return this.state;
        }
        this.state = 'in';
      }
      if (this.inString) {
        if (this.escaped) this.escaped = false;
        else if (ch === '\\') this.escaped = true;
        else if (ch === '"') this.inString = false;
        continue;
      }
      if (ch === '"') this.inString = true;
      else if (ch === '{' || ch === '[') this.depth++;
      else if (ch === '}' || ch === ']') {
        this.depth--;
        if (this.depth <= 0) this.state = 'done';
      }
    }
    return this.state;
  }
}

/** Dòng mở fence (``` / ~~~); null nếu không phải. */
function fenceOpen(text: string): { ch: string; len: number } | null {
  const f = FENCE_RE.exec(text);
  const mark = f?.[1];
  if (!mark || (mark[0] === '`' && (f?.[2] ?? '').includes('`'))) return null;
  return { ch: mark[0] ?? '`', len: mark.length };
}

/** Dòng đóng được fence `fence`. */
function closesFence(text: string, fence: { ch: string; len: number }): boolean {
  const f = FENCE_RE.exec(text);
  const mark = f?.[1];
  return !!mark && mark[0] === fence.ch && mark.length >= fence.len && (f?.[2] ?? '').trim() === '';
}

/** Tách tiền tố trích dẫn: số dấu `>` và phần còn lại. */
function splitQuotes(line: string): { depth: number; rest: string } {
  const prefix = QUOTE_PREFIX_RE.exec(line)?.[0] ?? '';
  return { depth: quoteDepth(prefix), rest: line.slice(prefix.length) };
}

/**
 * Các khối `:::quiz` của thân bài theo thứ tự, bỏ qua code fence (``` / ~~~, kể cả fence trong
 * trích dẫn / callout: fence kết thúc ở dòng đóng hoặc khi ra khỏi trích dẫn).
 *
 * Khối inline kết thúc ở dòng `:::` (cùng tiền tố trích dẫn). Gặp trước đó một dòng mở `:::quiz`
 * khác, một heading, một fence không bọc JSON, hay văn bản sau khi JSON đã đóng ngoặc → khối chưa
 * đóng ('unterminated'): khối lỗi chiếm dòng mở CÙNG phần JSON ngay sau (tới ngoặc đóng cân bằng,
 * fence bọc ngoài, hoặc hết đoạn nếu ngoặc không cân) để người học không thấy đáp án dưới dạng chữ;
 * phần còn lại của bài hiển thị bình thường.
 */
export function scanQuizBlocks(body: string): QuizBlock[] {
  if (!/:::quiz/i.test(body)) return [];
  // Bỏ \r cuối dòng (thân bài CRLF): chỉ số dòng giữ nguyên.
  const lines = body.split('\n').map((l) => (l.endsWith('\r') ? l.slice(0, -1) : l));
  const out: QuizBlock[] = [];
  let fence: { ch: string; len: number; depth: number } | null = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? '';
    if (fence) {
      const rest = stripQuotes(line, fence.depth);
      if (rest !== null) {
        if (closesFence(rest, fence)) fence = null;
        continue;
      }
      // Ra khỏi trích dẫn chứa fence: fence kết thúc, dòng này xét như thường.
      fence = null;
    }
    const quoted = splitQuotes(line);
    const opened = fenceOpen(quoted.rest);
    if (opened) {
      fence = { ...opened, depth: quoted.depth };
      continue;
    }
    const m = OPEN_RE.exec(line);
    if (!m) continue;
    const prefix = m[1] ?? '';
    const indent = m[2] ?? '';
    const depth = quoteDepth(prefix);
    const base = { start: i, prefix, indent };
    const attrs = parseQuizAttrs(m[3] ?? '');
    if (!attrs.ok) {
      out.push({ ...base, end: i + 1, kind: 'error', error: 'syntax', detail: attrs.detail });
      continue;
    }
    const item = attrs.values.get('item');
    const ref = attrs.values.get('ref');

    if (item !== undefined || ref !== undefined) {
      // Dạng tham chiếu: một dòng; `:::` ngay dòng sau (cùng tiền tố) thì gộp vào khối.
      const next = i + 1 < lines.length ? stripQuotes(lines[i + 1] ?? '', depth) : null;
      const end = next !== null && next.trim() === ':::' ? i + 2 : i + 1;
      const slug = (item ?? '').trim().toLowerCase();
      if (item === undefined || !ITEM_SLUG_RE.test(slug) || slug.length > 80) {
        out.push({ ...base, end, kind: 'error', error: 'item', detail: item });
      } else if (ref === undefined) {
        out.push({ ...base, end, kind: 'error', error: 'ref' });
      } else {
        const parsed = parseQuizRefList(ref);
        if (parsed.ok) out.push({ ...base, end, kind: 'ref', item: slug, refs: parsed.refs });
        else out.push({ ...base, end, kind: 'error', error: parsed.error, detail: parsed.detail });
      }
      i = end - 1;
      continue;
    }

    // Dạng inline: tới dòng `:::` (cùng tiền tố trích dẫn).
    const inner: string[] = [];
    const json = new JsonExtent();
    let wrap: { ch: string; len: number } | null = null;
    let wrapClosed = false;
    let close = -1;
    let stop = lines.length;
    // Dòng sau dòng cuối của phần JSON (khối chưa đóng chiếm tới đây); -1: chưa có.
    let claim = -1;
    let claimFrozen = false;
    let lastContent = -1;
    for (let j = i + 1; j < lines.length; j++) {
      const stripped = stripQuotes(lines[j] ?? '', depth);
      if (stripped === null) {
        stop = j;
        break;
      }
      if (stripped.trim() === ':::') {
        close = j;
        break;
      }
      if (OPEN_RE.test(stripped) || HEADING_RE.test(stripped)) {
        stop = j;
        break;
      }
      const blank = stripped.trim() === '';
      if (FENCE_RE.test(stripped)) {
        const wrapOpen: { ch: string; len: number } | null =
          !wrap && !wrapClosed && json.state === 'before' ? fenceOpen(stripped) : null;
        if (wrapOpen) {
          // Fence bọc ngoài JSON (```json … ```), unwrapFence bỏ đi khi khối đóng.
          wrap = wrapOpen;
        } else if (wrap && json.state !== 'in' && closesFence(stripped, wrap)) {
          wrap = null;
          wrapClosed = true;
          claim = j + 1;
          claimFrozen = true;
        } else {
          // Fence khác giữa khối: người soạn quên dòng `:::`.
          stop = j;
          break;
        }
      } else if (!blank) {
        if (wrapClosed || json.state === 'done') {
          stop = j;
          break;
        }
        const state = json.feed(stripped);
        if (!claimFrozen && state !== 'junk' && state !== 'before') claim = j + 1;
        if (state === 'done') claimFrozen = true;
      } else if (json.state === 'in' && !wrap) {
        // Ngoặc chưa cân mà gặp dòng trống: phần JSON (nếu khối không đóng) dừng ở đây.
        claimFrozen = true;
      }
      if (!blank) lastContent = j;
      inner.push(stripped);
    }
    if (close === -1) {
      // Fence bọc ngoài chưa đóng: Markdown sẽ hiện mọi dòng tới hết vùng thành code → chiếm hết.
      if (wrap && lastContent >= 0) claim = Math.max(claim, lastContent + 1);
      const end = Math.min(Math.max(i + 1, claim), stop);
      out.push({ ...base, end, kind: 'error', error: 'unterminated' });
      i = end - 1;
      continue;
    }
    const unwrapped = unwrapFence(inner);
    const text = unwrapped.lines.join('\n');
    const end = close + 1;
    if (text.trim() === '') out.push({ ...base, end, kind: 'error', error: 'empty' });
    else if (text.length > QUIZ_EMBED_MAX_INLINE)
      out.push({ ...base, end, kind: 'error', error: 'too_large' });
    else
      out.push({ ...base, end, kind: 'inline', json: text, jsonStart: i + 1 + unwrapped.offset });
    i = close;
  }
  return out;
}

/** Thân bài có khối `:::quiz` nào không (kể cả khối hỏng). */
export function hasQuizBlocks(body: string): boolean {
  return scanQuizBlocks(body).length > 0;
}

// ---- base64url (thuộc tính data-inline của <sv-quiz>) ----------------------------------------

/** Chuỗi → base64url của UTF-8 (không đệm '='). */
export function encodeBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** Ký tự hợp lệ của base64url (sanitize và QuizEmbed cùng kiểm). */
export const BASE64URL_RE = /^[A-Za-z0-9_-]*$/;

/** base64url → chuỗi UTF-8; null nếu sai bảng chữ / sai độ dài / không phải UTF-8 hợp lệ. */
export function decodeBase64Url(data: string): string | null {
  if (!BASE64URL_RE.test(data) || data.length % 4 === 1) return null;
  try {
    const b64 = data.replace(/-/g, '+').replace(/_/g, '/');
    const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
}
