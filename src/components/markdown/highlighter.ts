import { createHighlighterCoreSync, type LanguageRegistration, type ThemedToken } from 'shiki/core';
import { createJavaScriptRegexEngine } from 'shiki/engine/javascript';
import githubDark from 'shiki/themes/github-dark.mjs';
import githubLight from 'shiki/themes/github-light.mjs';
import type { CodeLanguage } from './languages';

/*
  Chunk lười của Shiki (P2-40), chỉ tải khi trang có khối code thuộc CODE_LANGUAGES.
  - Engine JavaScript (RegExp thuần) thay cho Oniguruma: không cần WebAssembly, nên không phải
    nới CSP (script-src thiếu 'wasm-unsafe-eval').
  - Hai theme cùng lúc, defaultColor: false: mỗi token mang --shiki-light/--shiki-dark, CSS trong
    index.css chọn theo [data-theme]. Đổi theme không phải tô lại.
  - Mỗi ngôn ngữ là một import riêng nên Vite tách thành chunk riêng, chỉ tải ngôn ngữ đang dùng.
*/

type LanguageModule = { default: LanguageRegistration[] };

const LOADERS: Record<CodeLanguage, () => Promise<LanguageModule>> = {
  javascript: () => import('shiki/langs/javascript.mjs'),
  typescript: () => import('shiki/langs/typescript.mjs'),
  python: () => import('shiki/langs/python.mjs'),
  c: () => import('shiki/langs/c.mjs'),
  cpp: () => import('shiki/langs/cpp.mjs'),
  java: () => import('shiki/langs/java.mjs'),
  sql: () => import('shiki/langs/sql.mjs'),
  shellscript: () => import('shiki/langs/shellscript.mjs'),
  json: () => import('shiki/langs/json.mjs'),
  html: () => import('shiki/langs/html.mjs'),
  css: () => import('shiki/langs/css.mjs'),
  markdown: () => import('shiki/langs/markdown.mjs'),
};

const highlighter = createHighlighterCoreSync({
  themes: [githubLight, githubDark],
  langs: [],
  // forgiving: bỏ qua mẫu regex engine JS không hỗ trợ thay vì ném lỗi cả ngữ pháp.
  engine: createJavaScriptRegexEngine({ forgiving: true }),
});

const loaded = new Set<CodeLanguage>();
const pending = new Map<CodeLanguage, Promise<boolean>>();

export function isLanguageLoaded(lang: CodeLanguage): boolean {
  return loaded.has(lang);
}

/** Tải ngữ pháp một lần; true khi đã sẵn sàng, false khi tải hỏng (lần sau thử lại). */
export function loadLanguage(lang: CodeLanguage): Promise<boolean> {
  if (loaded.has(lang)) return Promise.resolve(true);
  let promise = pending.get(lang);
  if (!promise) {
    promise = LOADERS[lang]().then(
      (mod) => {
        highlighter.loadLanguageSync(mod.default);
        loaded.add(lang);
        return true;
      },
      () => {
        pending.delete(lang);
        return false;
      },
    );
    pending.set(lang, promise);
  }
  return promise;
}

/** Tô màu đồng bộ; chỉ gọi sau khi isLanguageLoaded(lang). */
export function tokenize(code: string, lang: CodeLanguage): ThemedToken[][] {
  return highlighter.codeToTokens(code, {
    lang,
    themes: { light: 'github-light', dark: 'github-dark' },
    defaultColor: false,
    // Dòng rất dài (dữ liệu nén, base64) để nguyên chữ, không tốn thời gian tô.
    tokenizeMaxLineLength: 1000,
  }).tokens;
}
