import { useContext, useEffect, useState, useSyncExternalStore, type ReactElement } from 'react';
import { t } from '../../i18n/t';
import { ThemeContext } from '../../theme/ThemeContext';
import type { MermaidTheme } from './mermaid';

/*
  Khối ```mermaid (P4-03). Mermaid là chunk riêng (./mermaid, kèm DOMPurify), chỉ tải khi gặp
  sơ đồ. Trong lúc tải và khi mã sai: hiện lại khối code gốc (đã qua sanitize) kèm một dòng báo.
  Đổi theme app thì vẽ lại bằng theme tương ứng.
*/

type MermaidModule = typeof import('./mermaid');

let modulePromise: Promise<MermaidModule> | undefined;

function loadMermaid(): Promise<MermaidModule> {
  modulePromise ??= import('./mermaid').catch((error: unknown) => {
    modulePromise = undefined;
    throw error;
  });
  return modulePromise;
}

// Ngoài ThemeProvider (test, trang nhúng): đọc data-theme của <html> mà theme-init.js đặt.
function subscribeHtmlTheme(onChange: () => void): () => void {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  return () => observer.disconnect();
}

function htmlTheme(): MermaidTheme {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}

function useMermaidTheme(): MermaidTheme {
  const ctx = useContext(ThemeContext);
  const fromHtml = useSyncExternalStore(subscribeHtmlTheme, htmlTheme, () => 'light' as const);
  return ctx?.theme ?? fromHtml;
}

type State =
  | { status: 'loading' }
  | { status: 'done'; svg: string; key: string }
  | { status: 'error'; key: string };

export interface MermaidBlockProps {
  code: string;
  /** Khối <pre> gốc, hiện khi đang tải hoặc vẽ hỏng. */
  fallback: ReactElement;
}

export function MermaidBlock({ code, fallback }: MermaidBlockProps) {
  const theme = useMermaidTheme();
  const key = `${theme}\n${code}`;
  const [state, setState] = useState<State>({ status: 'loading' });

  useEffect(() => {
    let alive = true;
    loadMermaid()
      .then((mod) => mod.renderMermaid(code, theme))
      .then(
        (svg) => alive && setState({ status: 'done', svg, key }),
        () => alive && setState({ status: 'error', key }),
      );
    return () => {
      alive = false;
    };
  }, [code, theme, key]);

  // Đang vẽ lại sau khi đổi theme / sửa mã: giữ hình cũ cho khỏi nháy.
  if (state.status === 'done') {
    return (
      <figure
        className="sv-mermaid my-0 flex max-w-full justify-center overflow-x-auto rounded-lg border border-border bg-surface p-3"
        data-mermaid=""
        // SVG đã qua sanitizeSvg (DOMPurify hồ sơ SVG, không foreignObject/style/href lạ).
        dangerouslySetInnerHTML={{ __html: state.svg }}
      />
    );
  }

  const failed = state.status === 'error' && state.key === key;
  return (
    <div aria-busy={!failed || undefined}>
      {fallback}
      {failed && (
        <p role="note" className="mt-1 text-xs text-muted">
          {t('reader.mermaid.error')}
        </p>
      )}
    </div>
  );
}
