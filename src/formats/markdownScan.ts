// Quét Markdown theo dòng (biết đang ở trong code fence hay không), bỏ code inline, tìm / đổi tham chiếu
// `asset:` bỏ qua code. Dùng chung cho SVLF (bài học) và SVQF / SVAF (quiz), nên tách khỏi svlf.ts để
// warnings.ts dùng được mà không vòng import.

/** Tên asset hợp lệ (khớp check `assets.name` ở 009): chữ thường, [a-z0-9._-], không kết thúc bằng '.'. */
export const ASSET_NAME_RE = /^[a-z0-9](?:[a-z0-9._-]*[a-z0-9_-])?$/;

/** Độ dài tối đa của tên asset (khớp check `assets.name` ở 009). */
export const ASSET_NAME_MAX = 120;

// ---- Quét thân bài theo dòng (biết đang ở trong code fence hay không) ----------------------------

export const FENCE_RE = /^[ \t]*(`{3,}|~{3,})(.*)$/;

export interface ScannedLine {
  text: string;
  /** Chỉ số dòng trong thân bài (từ 0). */
  index: number;
  kind: 'text' | 'fence-open' | 'fence-close' | 'code';
  /** Ngôn ngữ của fence mở (chữ thường, có thể rỗng). */
  lang?: string;
}

export function scanLines(body: string): ScannedLine[] {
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
export function stripInlineCode(line: string): string {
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

// ---- Tham chiếu asset: ---------------------------------------------------------------------------

// Khớp quizAssetRefs của warnings.ts và markdown_asset_refs ở 009 (bỏ dấu câu dính cuối).
// Ký tự đứng trước `asset:` so theo ASCII (\w của Postgres gồm cả chữ Unicode, của JS thì không).
const ASSET_REF_RE = /(?<![A-Za-z0-9_-])asset:([^\s()"'<>[\]]+)/g;
const TRAILING_PUNCT_RE = /[.,;:!?]+$/;

export interface AssetRefMatch {
  name: string;
  index: number;
}

export function assetMatches(body: string): AssetRefMatch[] {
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
