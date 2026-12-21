import { Maximize, Minimize, TriangleAlert } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { t } from '../../i18n/t';
import { env } from '../../lib/env';
import { cx } from '../ui/cx';
import { IconButton } from '../ui/IconButton';
import { LoadError } from '../ui/LoadError';
import { Spinner } from '../ui/Spinner';
import { PSEUDO_FULLSCREEN_CLASS, useFullscreen } from '../useFullscreen';
import {
  acceptLoaderMessage,
  createNonce,
  initMessage,
  loaderUrl,
  MAX_HTML_CHARS,
  normalizeSandboxOrigin,
  renderMessage,
  SANDBOX_IFRAME_SANDBOX,
} from './protocol';

/*
  Khung hiển thị mục `html` (P4-16, P4-17, D-31). Trang tự chứa (vd. nmthck1) chạy trong iframe
  `sandbox` KHÔNG có allow-same-origin: script trong trang không đọc được phiên Supabase,
  localStorage hay DOM của app.

  - Có VITE_SANDBOX_ORIGIN: iframe trỏ tới trang loader trên origin riêng (Worker
    studyvault-sandbox, CSP riêng cho phép script inline nhưng cấm kết nối mạng), HTML gửi qua
    postMessage theo giao thức trong ./protocol.ts (bắt tay bằng nonce, kiểm nguồn hai chiều).
  - Không có: lùi về srcdoc, kèm thông báo — srcdoc thừa hưởng CSP của app nên script inline của
    trang bị chặn (05 §7).
  HTML do trang gọi tải sẵn (qua phiên hiện tại) rồi truyền vào prop `html`.
*/

const READY_TIMEOUT_MS = 15_000;

export interface HtmlFrameProps {
  html: string;
  title: string;
  className?: string;
  /** Mặc định lấy VITE_SANDBOX_ORIGIN; truyền để test hoặc tắt (chuỗi rỗng). */
  sandboxOrigin?: string;
}

type Status = 'loading' | 'rendered' | 'timeout' | 'too_large' | 'bad_message';

export function HtmlFrame({
  html,
  title,
  className,
  sandboxOrigin = env.VITE_SANDBOX_ORIGIN,
}: HtmlFrameProps) {
  const origin = useMemo(
    () => normalizeSandboxOrigin(sandboxOrigin, window.location.origin),
    [sandboxOrigin],
  );
  const rootRef = useRef<HTMLDivElement | null>(null);
  const fs = useFullscreen(rootRef);
  const tooLarge = html.length > MAX_HTML_CHARS;

  return (
    <div
      ref={rootRef}
      role="region"
      aria-label={t('reader.html.region', { title })}
      // Toàn màn hình: thay hẳn khung thường (cx chỉ nối chuỗi; rounded-xl đứng sau rounded-none
      // trong CSS nên nối thêm không bỏ được bo góc).
      className={
        fs.pseudo
          ? cx('flex flex-col overflow-hidden bg-surface', PSEUDO_FULLSCREEN_CLASS)
          : fs.native
            ? 'flex h-full flex-col overflow-hidden bg-surface'
            : cx(
                'flex h-[80dvh] min-h-96 flex-col overflow-hidden rounded-xl border border-border bg-surface',
                className,
              )
      }
    >
      <div className="flex items-center gap-2 border-b border-border px-2 py-1">
        <p className="min-w-0 flex-1 truncate px-1 text-sm font-medium text-text">{title}</p>
        <IconButton
          label={fs.active ? t('reader.html.exitFullscreen') : t('reader.html.fullscreen')}
          icon={
            fs.active ? (
              <Minimize className="size-5" aria-hidden="true" />
            ) : (
              <Maximize className="size-5" aria-hidden="true" />
            )
          }
          onClick={() => void fs.toggle()}
        />
      </div>
      {tooLarge ? (
        <div className="flex flex-1 items-center justify-center p-4">
          <LoadError message={t('reader.html.tooLarge')} className="w-full max-w-md" />
        </div>
      ) : origin ? (
        <SandboxedFrame html={html} title={title} origin={origin} />
      ) : (
        <SrcdocFrame html={html} title={title} />
      )}
    </div>
  );
}

function SrcdocFrame({ html, title }: { html: string; title: string }) {
  return (
    <>
      <p
        role="note"
        className="flex items-start gap-2 border-b border-border bg-surface-2 px-3 py-2 text-xs text-muted"
      >
        <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
        <span>{t('reader.html.noSandbox')}</span>
      </p>
      <iframe
        title={title}
        sandbox={SANDBOX_IFRAME_SANDBOX}
        srcDoc={html}
        referrerPolicy="no-referrer"
        className="min-h-0 w-full flex-1 border-0 bg-paper"
      />
    </>
  );
}

interface FrameProps {
  html: string;
  title: string;
  origin: string;
}

function SandboxedFrame(props: FrameProps) {
  const [attempt, setAttempt] = useState(0);
  // Thử lại = iframe mới + nonce mới (dựng lại cả phiên).
  return <SandboxSession key={attempt} {...props} onRetry={() => setAttempt((n) => n + 1)} />;
}

function SandboxSession({ html, title, origin, onRetry }: FrameProps & { onRetry: () => void }) {
  const frameRef = useRef<HTMLIFrameElement | null>(null);
  const [nonce] = useState(createNonce);
  const [status, setStatus] = useState<Status>('loading');
  const ready = useRef(false);
  const latest = useRef({ html, title });
  useLayoutEffect(() => {
    latest.current = { html, title };
  }, [html, title]);

  const send = useCallback((message: ReturnType<typeof initMessage>) => {
    // Loader ở origin mờ (sandbox, không allow-same-origin): chỉ '*' mới tới được. An toàn vì
    // gửi thẳng vào contentWindow của iframe do app tạo với src cố định, và HTML chỉ đi sau
    // khi loader đã trả đúng nonce.
    frameRef.current?.contentWindow?.postMessage(message, '*');
  }, []);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const msg = acceptLoaderMessage(event, {
        frame: frameRef.current?.contentWindow,
        nonce,
        sandboxOrigin: origin,
      });
      if (!msg) return;
      if (msg.type === 'ready') {
        if (ready.current) return;
        ready.current = true;
        send(renderMessage(nonce, latest.current.html, latest.current.title));
      } else if (msg.type === 'rendered') {
        setStatus('rendered');
      } else {
        setStatus(msg.code);
      }
    };
    window.addEventListener('message', onMessage);
    const timer = window.setTimeout(() => {
      if (!ready.current) setStatus('timeout');
    }, READY_TIMEOUT_MS);
    return () => {
      window.removeEventListener('message', onMessage);
      window.clearTimeout(timer);
    };
  }, [nonce, origin, send]);

  // Nội dung đổi sau khi đã hiển thị (vd. trang gọi tải lại): gửi lại, cùng nonce.
  useEffect(() => {
    if (ready.current) send(renderMessage(nonce, html, title));
  }, [html, title, nonce, send]);

  if (status === 'timeout' || status === 'too_large' || status === 'bad_message') {
    return (
      <div className="flex flex-1 items-center justify-center p-4">
        <LoadError
          message={status === 'too_large' ? t('reader.html.tooLarge') : t('reader.html.loadFailed')}
          onRetry={status === 'timeout' ? onRetry : undefined}
          className="w-full max-w-md"
        />
      </div>
    );
  }

  return (
    <div className="relative min-h-0 flex-1">
      <iframe
        ref={frameRef}
        title={title}
        src={loaderUrl(origin)}
        sandbox={SANDBOX_IFRAME_SANDBOX}
        allow="fullscreen"
        // Worker đọc origin từ Referer để thêm Deploy Preview vào frame-ancestors.
        referrerPolicy="origin"
        onLoad={() => send(initMessage(nonce))}
        className="size-full border-0 bg-paper"
      />
      {status === 'loading' && (
        <div className="absolute inset-0 flex items-center justify-center bg-surface">
          <Spinner size="lg" label={t('reader.html.loading')} />
        </div>
      )}
    </div>
  );
}
