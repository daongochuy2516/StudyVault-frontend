import {
  Fragment,
  useEffect,
  useMemo,
  useReducer,
  type CSSProperties,
  type ReactElement,
  type ReactNode,
} from 'react';
import type { ThemedToken } from 'shiki/core';
import { resolveCodeLanguage, type CodeLanguage } from './languages';

/*
  Khối code có tô màu (P2-40). Shiki tải lười qua highlighter.ts; trong lúc chờ, khi tải hỏng,
  khi ngôn ngữ lạ hoặc code quá dài thì hiện nguyên <pre><code> gốc (đã qua sanitize).
  Token render thành <span> bằng React, không dùng innerHTML.
*/

type HighlighterModule = typeof import('./highlighter');

// Dùng chung cho mọi khối: tải module một lần, sau đó tô đồng bộ ngay lần render đầu (không
// nháy khi chuyển câu quiz làm khối code mount lại).
let highlighterModule: HighlighterModule | undefined;
let highlighterPromise: Promise<HighlighterModule | undefined> | undefined;

function loadHighlighter(): Promise<HighlighterModule | undefined> {
  highlighterPromise ??= import('./highlighter').then(
    (mod) => (highlighterModule = mod),
    () => {
      highlighterPromise = undefined;
      return undefined;
    },
  );
  return highlighterPromise;
}

async function ensureLanguage(lang: CodeLanguage): Promise<boolean> {
  const mod = await loadHighlighter();
  return mod ? mod.loadLanguage(lang) : false;
}

/** Quá ngưỡng này để chữ thường: tô màu chạy trên luồng chính. */
const MAX_HIGHLIGHT_CHARS = 20_000;

function useTokens(code: string, lang: CodeLanguage | undefined): ThemedToken[][] | undefined {
  const [, rerender] = useReducer((n: number) => n + 1, 0);
  const ready = lang !== undefined && highlighterModule?.isLanguageLoaded(lang) === true;

  useEffect(() => {
    if (!lang || ready) return;
    let alive = true;
    void ensureLanguage(lang).then((ok) => {
      if (alive && ok) rerender();
    });
    return () => {
      alive = false;
    };
  }, [lang, ready]);

  return useMemo(() => {
    if (!ready || !lang || !highlighterModule) return undefined;
    try {
      return highlighterModule.tokenize(code, lang);
    } catch {
      return undefined;
    }
  }, [ready, lang, code]);
}

export interface CodeBlockProps {
  /** Tên ngôn ngữ ghi trong fence, chưa chuẩn hoá. */
  language: string;
  code: string;
  /** className của thẻ <code> gốc (language-xxx), giữ nguyên khi đã tô. */
  codeClassName?: string;
  /** Khối <pre> gốc, hiện khi chưa tô được. */
  fallback: ReactElement;
}

export function CodeBlock({ language, code, codeClassName, fallback }: CodeBlockProps) {
  // Fence luôn kết thúc bằng '\n'; bỏ đi để không sinh dòng trống cuối.
  const source = code.endsWith('\n') ? code.slice(0, -1) : code;
  const lang = source.length <= MAX_HIGHLIGHT_CHARS ? resolveCodeLanguage(language) : undefined;
  const tokens = useTokens(source, lang);
  if (!tokens) return fallback;

  return (
    <pre className="sv-shiki" data-language={lang}>
      <code className={codeClassName}>{renderLines(tokens)}</code>
    </pre>
  );
}

function renderLines(lines: ThemedToken[][]): ReactNode {
  return lines.map((line, i) => (
    <Fragment key={i}>
      {i > 0 && '\n'}
      {line.map((token, j) => (
        // htmlStyle chỉ chứa biến --shiki-* (màu, kiểu chữ) do Shiki sinh từ theme.
        <span key={j} style={token.htmlStyle as CSSProperties | undefined}>
          {token.content}
        </span>
      ))}
    </Fragment>
  ));
}
