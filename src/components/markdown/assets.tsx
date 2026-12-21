import { createContext, useContext, type ReactNode } from 'react';

/*
  Tham chiếu `asset:<tên>` trong bài học (07 §2.3) → URL thật (signed URL qua Worker stvfiles,
  hoặc blob: khi xem trước trong trình soạn). Markdown không tự gọi API: trang chứa nó lấy URL
  theo lô (extractAssetRefs → một lần gọi `files` sign-download cho mọi tên) rồi bọc
  <MarkdownAssetsProvider resolve={…}>. Tên chưa có URL hiện khung giữ chỗ.
*/

export type AssetResolver = (name: string) => string | undefined;

export interface MarkdownAssets {
  resolve?: AssetResolver;
  /** Đang lấy URL theo lô: khung giữ chỗ hiện "đang tải" thay vì "thiếu ảnh". */
  pending?: boolean;
}

export const MarkdownAssetsContext = createContext<MarkdownAssets>({});

export interface MarkdownAssetsProviderProps extends MarkdownAssets {
  children: ReactNode;
}

export function MarkdownAssetsProvider({
  resolve,
  pending,
  children,
}: MarkdownAssetsProviderProps) {
  return <MarkdownAssetsContext value={{ resolve, pending }}>{children}</MarkdownAssetsContext>;
}

export function useMarkdownAssets(): MarkdownAssets {
  return useContext(MarkdownAssetsContext);
}

export const ASSET_PREFIX = 'asset:';

export function isAssetUrl(url: string): boolean {
  return url.trim().toLowerCase().startsWith(ASSET_PREFIX);
}

/** micromark mã hoá phần đích của link (dấu tiếng Việt, khoảng trắng) nên phải giải mã lại tên. */
export function assetName(url: string): string {
  const raw = url.trim().slice(ASSET_PREFIX.length);
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

// URL resolver trả về cũng coi là dữ liệu ngoài: chỉ nhận https/http (signed URL), blob: (ảnh
// vừa dán trong trình soạn) và đường dẫn cùng origin bắt đầu bằng một '/'.
const SAFE_RESOLVED = /^(?:https?:\/\/|blob:)/i;

export function safeResolvedUrl(url: string | undefined): string | undefined {
  if (!url) return undefined;
  const value = url.trim();
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code < 0x20 || code === 0x7f) return undefined;
  }
  if (SAFE_RESOLVED.test(value)) return value;
  if (value.startsWith('/') && !value.startsWith('//') && !value.includes('\\')) return value;
  return undefined;
}

// Đích link/ảnh: `(asset:a.png)`, `(<asset:sơ đồ.png> "tiêu đề")`, và định nghĩa tham chiếu
// `[x]: asset:a.png`. Bỏ qua khối code rào và code inline.
const INLINE_REF = /\]\(\s*(?:<(asset:[^>\n]*)>|(asset:[^\s)]+))/gi;
const DEFINITION_REF = /^ {0,3}\[[^\]\n]+\]:\s*(?:<(asset:[^>\n]*)>|(asset:\S+))/gim;
const FENCE = /^ {0,3}(`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:^ {0,3}\1[`~]*[ \t]*$|(?![\s\S]))/gm;
const INLINE_CODE = /(`+)(?!`)[\s\S]*?[^`]\1(?!`)/g;

/**
 * Tên mọi asset được tham chiếu trong Markdown (không trùng, theo thứ tự gặp), để trang lấy
 * signed URL một lần cho cả bài. Có thể thừa tên (vd. trong HTML bị lọc) nhưng không thiếu
 * tên nào Markdown sẽ hiển thị.
 */
export function extractAssetRefs(markdown: string): string[] {
  const text = markdown.replace(FENCE, '').replace(INLINE_CODE, '');
  const names = new Set<string>();
  for (const re of [INLINE_REF, DEFINITION_REF]) {
    re.lastIndex = 0;
    for (const m of text.matchAll(re)) {
      const ref = m[1] ?? m[2];
      if (!ref) continue;
      const name = assetName(ref);
      if (name) names.add(name);
    }
  }
  return [...names];
}
