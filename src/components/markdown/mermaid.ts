import DOMPurify from 'dompurify';
import { createMermaid, type InitializeConfig } from 'mermaid';

/*
  Chunk lười của Mermaid (P4-03): chỉ tải khi bài có khối ```mermaid. Mã sơ đồ do người soạn
  (hoặc Claude) viết nên coi là không tin cậy, ba lớp:

  1. securityLevel 'strict' (mặc định của v13, ghi rõ để không ai nới): click/callback tắt, link
     chỉ http/https/mailto/tương đối. Không bật HTML labels hay imageLabels (thẻ HTML trong nhãn
     hiện nguyên văn, không có <foreignObject>).
  2. Khoá thêm `secure`: diagram text (front matter, %%{init}%%) không được đổi theme, màu, font,
     cỡ giới hạn — tránh tiêm CSS qua themeVariables/themeCSS.
  3. SVG ra (Mermaid v13 vốn "inert": không <style>, <script>, on*) vẫn qua DOMPurify hồ sơ SVG,
     bỏ foreignObject/style/a, bỏ mọi href trừ neo nội bộ '#…'. Kết quả mới được gắn vào DOM.
*/

export type MermaidTheme = 'light' | 'dark';

const SECURE_KEYS = [
  'secure',
  'securityLevel',
  'startOnLoad',
  'maxTextSize',
  'maxEdges',
  'theme',
  'themeVariables',
  'themeCSS',
  'darkMode',
  'fontFamily',
  'altFontFamily',
  'imageLabels',
  'htmlLabels',
  'html',
  'limits',
  'output',
  'linkSchemes',
];

/** Cấu hình gọi `initialize` cho mỗi theme (xuất ra để test kiểm các khoá an toàn). */
export function mermaidConfig(theme: MermaidTheme): InitializeConfig {
  return {
    startOnLoad: false,
    securityLevel: 'strict',
    theme: theme === 'dark' ? 'dark' : 'default',
    darkMode: theme === 'dark',
    imageLabels: false,
    fontFamily: "'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif",
    secure: SECURE_KEYS,
    maxTextSize: 50_000,
    maxEdges: 500,
  };
}

// Mỗi theme một đối tượng API riêng (cấu hình đóng băng khi initialize), tạo khi cần.
const instances = new Map<MermaidTheme, ReturnType<typeof createMermaid>>();

function instanceFor(theme: MermaidTheme) {
  let api = instances.get(theme);
  if (!api) {
    api = createMermaid();
    api.initialize(mermaidConfig(theme));
    instances.set(theme, api);
  }
  return api;
}

const FORBID_TAGS = [
  'foreignObject',
  'style',
  'script',
  'a',
  'iframe',
  'image',
  'use',
  'animate',
  'set',
];

let hooked = false;

function ensureHook(): void {
  if (hooked) return;
  hooked = true;
  DOMPurify.addHook('uponSanitizeAttribute', (_node, data) => {
    const name = data.attrName.toLowerCase();
    if (name === 'href' || name === 'xlink:href') {
      if (!data.attrValue.trim().startsWith('#')) data.keepAttr = false;
    }
    // url(...) ngoài neo nội bộ (marker/gradient) có thể tải tài nguyên lạ.
    if (/url\(\s*['"]?(?!#)/i.test(data.attrValue)) data.keepAttr = false;
  });
}

/** Lọc SVG trước khi gắn vào DOM. Trả chuỗi rỗng nếu không còn <svg> hợp lệ. */
export function sanitizeSvg(svg: string): string {
  ensureHook();
  const clean = DOMPurify.sanitize(svg, {
    USE_PROFILES: { svg: true, svgFilters: true },
    FORBID_TAGS,
    ADD_ATTR: ['aria-roledescription'],
  });
  return clean.trimStart().startsWith('<svg') ? clean : '';
}

let counter = 0;

/** Dựng sơ đồ thành SVG đã lọc. Ném lỗi khi mã sai cú pháp (component hiện lại khối code). */
export async function renderMermaid(source: string, theme: MermaidTheme): Promise<string> {
  counter += 1;
  const { svg } = await instanceFor(theme).render(`sv-mermaid-${counter}`, source);
  const clean = sanitizeSvg(svg);
  if (!clean) throw new Error('mermaid_empty');
  return clean;
}
