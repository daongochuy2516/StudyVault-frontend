import { ChevronRight, CloudOff, ListChecks, RefreshCw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router';
import type { RegisterSWOptions } from 'virtual:pwa-register';
import {
  useBrowserOffline,
  useOfflineLibrary,
  useOfflineSignOutPurge,
  type OfflineAccess,
} from '../api/offline';
import { t } from '../i18n/t';
import { formatDate, formatTime } from '../lib/format';
import type { CachedItemMeta } from '../lib/offline/quizCache';
import { Button, Modal, cx } from './ui';

type UpdateSW = (reloadPage?: boolean) => Promise<void>;
export type RegisterSW = (options: RegisterSWOptions) => UpdateSW;

/** Đang làm bài (màn play của quiz, ?view=play): không hiện thẻ, không tải lại giữa chừng. */
export function isActiveQuiz(search: string): boolean {
  return new URLSearchParams(search).get('view') === 'play';
}

/** /s/:spaceSlug/:itemSlug (trang mục). */
export function isItemPath(pathname: string): boolean {
  return /^\/s\/[^/]+\/[^/]+/.test(pathname);
}

/** Bấm "Tải lại" mà service worker mới không nắm quyền trong chừng này: tải lại thường. */
const RELOAD_FALLBACK_MS = 4000;

function reloadPage(): void {
  window.location.reload();
}

/*
  Đăng ký một lần cho cả app (StrictMode chạy effect hai lần). Callback của registerSW trỏ vào
  `handlers`, PwaUpdater đang gắn thay bằng hàm của nó. Không có PwaUpdater nào gắn: tải lại như
  mặc định của vite-plugin-pwa, trừ khi đang làm bài.
*/
const defaultHandlers = {
  needRefresh: () => {},
  needReload: () => {
    if (!isActiveQuiz(window.location.search)) reloadPage();
  },
};
const handlers = { ...defaultHandlers };
let registration: Promise<UpdateSW | null> | null = null;

const loadRegisterSW = (): Promise<RegisterSW> =>
  import('virtual:pwa-register').then((m) => m.registerSW);

function registerOnce(load: () => Promise<RegisterSW>): Promise<UpdateSW | null> {
  registration ??= load()
    .then((registerSW) =>
      registerSW({
        immediate: true,
        onNeedRefresh: () => handlers.needRefresh(),
        // Service worker mới vừa nắm quyền trang (tab này hoặc tab khác bấm "Tải lại", hay lỗi
        // chunk gửi SKIP_WAITING). Mặc định thư viện tải lại ngay: không được khi đang làm bài.
        onNeedReload: () => handlers.needReload(),
        onRegisteredSW(_url, reg) {
          // Tab mở lâu (học cả buổi): hỏi bản mới mỗi giờ.
          if (reg) window.setInterval(() => void reg.update().catch(() => undefined), 3_600_000);
        },
      }),
    )
    .catch(() => null);
  return registration;
}

/** Test: quên lần đăng ký trước. */
export function resetPwaRegistrationForTesting(): void {
  registration = null;
  Object.assign(handlers, defaultHandlers);
}

export interface PwaUpdaterProps {
  /** Mặc định: chỉ bản build có service worker (dev và test không đăng ký). */
  enabled?: boolean;
  /** Test: thay `virtual:pwa-register`. */
  loadRegister?: () => Promise<RegisterSW>;
  /** Test: thay window.location.reload. */
  reload?: () => void;
}

/**
 * PWA (P6-20, D-40): đăng ký service worker (registerType 'prompt'), hiện thẻ "Có bản mới · Tải lại"
 * khi có bản mới, nút "Quiz đã lưu" khi mất mạng, và dọn bản lưu offline của phiên vừa đăng xuất.
 * Gắn một dòng trong AppLayout. Không chèn script vào index.html (CSP).
 *
 * Đang làm bài (?view=play): không hiện thẻ và không tải lại, kể cả khi tab khác đã cho bản mới
 * nắm quyền; rời màn làm bài thì thẻ hiện để người học tự bấm tải lại.
 */
export function PwaUpdater({
  enabled = import.meta.env.PROD &&
    typeof navigator !== 'undefined' &&
    'serviceWorker' in navigator,
  loadRegister = loadRegisterSW,
  reload = reloadPage,
}: PwaUpdaterProps = {}) {
  useOfflineSignOutPurge();
  const [needRefresh, setNeedRefresh] = useState(false);
  // Bản mới đã nắm quyền trang này lúc đang làm bài: phải tải lại, chờ người học làm xong.
  const [takenOver, setTakenOver] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [reloading, setReloading] = useState(false);
  const updateRef = useRef<UpdateSW | null>(null);
  const { pathname, search } = useLocation();
  const active = isActiveQuiz(search);
  const activeRef = useRef(active);
  const reloadRef = useRef(reload);

  useEffect(() => {
    activeRef.current = active;
    reloadRef.current = reload;
  }, [active, reload]);

  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    handlers.needRefresh = () => setNeedRefresh(true);
    handlers.needReload = () => {
      if (!activeRef.current) {
        reloadRef.current();
        return;
      }
      setTakenOver(true);
      setDismissed(false);
    };
    void registerOnce(loadRegister).then((update) => {
      if (alive) updateRef.current = update;
    });
    return () => {
      alive = false;
      Object.assign(handlers, defaultHandlers);
    };
  }, [enabled, loadRegister]);

  const offline = useBrowserOffline();
  const showUpdate = (needRefresh || takenOver) && !dismissed && !active;
  // Trang mục (/s/:space/:item): quiz đã lưu đang mở sẵn kèm băng "đang dùng bản đã lưu", còn nút
  // nổi thì che thanh "Bắt đầu" dính đáy trên điện thoại. Trang khác (chủ, không gian) vẫn có nút.
  const showLibrary = offline && !active && !isItemPath(pathname);
  if (!showUpdate && !showLibrary) return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-[60] flex flex-col items-start gap-2 p-4 print:hidden sm:bottom-0 sm:right-auto sm:w-96 sm:pb-[max(1rem,env(safe-area-inset-bottom))]">
      {showLibrary && <OfflineLibrary />}
      {showUpdate && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-auto flex w-full flex-col gap-3 rounded-xl border border-border bg-surface p-4 text-text shadow-lg"
        >
          <div className="flex items-start gap-3">
            <RefreshCw className="mt-0.5 size-5 shrink-0 text-accent" aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-sm font-semibold">{t('pwa.update.title')}</p>
              <p className="text-sm text-muted">{t('pwa.update.body')}</p>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" size="sm" onClick={() => setDismissed(true)}>
              {t('pwa.update.later')}
            </Button>
            <Button
              size="sm"
              loading={reloading}
              onClick={() => {
                setReloading(true);
                const update = updateRef.current;
                // Bản mới đã nắm quyền (takenOver): không còn worker chờ, tải lại thường.
                if (takenOver || !update) {
                  reload();
                  return;
                }
                void update(true);
                // Worker chờ đã biến mất (bị thay bởi bản mới hơn…): đừng để nút quay mãi.
                window.setTimeout(reload, RELOAD_FALLBACK_MS);
              }}
            >
              {t('pwa.update.reload')}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Trình duyệt báo offline và danh tính này có quiz đã lưu: nút mở danh sách. Cần cho bản cài lên màn
 * hình chính (không có thanh địa chỉ để gõ lại link quiz) và trang chủ (danh sách không gian cần mạng).
 */
function OfflineLibrary() {
  const library = useOfflineLibrary();
  const [open, setOpen] = useState(false);
  const spaces = library.data ?? [];
  const count = spaces.reduce((n, s) => n + s.items.length, 0);
  if (count === 0) return null;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        // Lớp của thẻ (z-[60]) nằm trên hộp thoại (z-50): ẩn nút khi hộp thoại của nó đang mở, không
        // thì nút che mục đầu danh sách trên điện thoại. invisible (không gỡ) để trả focus về nút khi đóng.
        className={cx(
          'pointer-events-auto inline-flex min-h-11 items-center gap-2 rounded-full border border-border bg-surface px-4 text-sm font-medium text-text shadow-lg transition-colors hover:bg-surface-2 sm:min-h-9',
          open && 'invisible',
        )}
      >
        <CloudOff className="size-4 shrink-0 text-warning" aria-hidden="true" />
        {t('pwa.library.open', { n: count })}
      </button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title={t('pwa.library.title')}
        description={t('pwa.library.body')}
      >
        <OfflineQuizList spaces={spaces} showSpaceTitles onNavigate={() => setOpen(false)} />
      </Modal>
    </>
  );
}

export interface OfflineQuizListProps {
  spaces: readonly Pick<OfflineAccess, 'access' | 'items'>[];
  /** Nhiều không gian: tiêu đề nhóm theo tên không gian. */
  showSpaceTitles?: boolean;
  onNavigate?: () => void;
}

/** Danh sách quiz đã lưu offline (P6-20): trang không gian khi mất mạng và hộp "Quiz đã lưu". */
export function OfflineQuizList({
  spaces,
  showSpaceTitles = false,
  onNavigate,
}: OfflineQuizListProps) {
  return (
    <div className="space-y-6">
      {spaces.map(({ access, items }) => {
        const space = access.space;
        if (!space || items.length === 0) return null;
        return (
          <section key={space.slug} aria-label={space.title}>
            {showSpaceTitles && (
              <h3 className="mb-2 px-3 text-sm font-semibold uppercase tracking-wide text-muted">
                {space.title}
              </h3>
            )}
            <ul className="divide-y divide-border rounded-2xl border border-border bg-surface p-1">
              {items.map((item) => (
                <OfflineQuizRow
                  key={item.itemId}
                  href={`/s/${space.slug}/${item.itemSlug}`}
                  item={item}
                  onNavigate={onNavigate}
                />
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

function OfflineQuizRow({
  href,
  item,
  onNavigate,
}: {
  href: string;
  item: CachedItemMeta;
  onNavigate?: () => void;
}) {
  const at = new Date(item.cachedAt);
  return (
    <li>
      <Link
        to={href}
        onClick={onNavigate}
        className="flex min-h-14 min-w-0 items-start gap-3 rounded-xl p-3 transition-colors hover:bg-surface-2"
      >
        <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent">
          <ListChecks className="size-5" aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-medium break-words text-text">{item.title}</span>
          {item.summary && (
            <span className="mt-0.5 line-clamp-2 block text-sm text-muted">{item.summary}</span>
          )}
          <span className="mt-0.5 block text-xs text-muted">
            {t('pwa.offline.savedAt', { time: formatTime(at), date: formatDate(at.toISOString()) })}
          </span>
        </span>
        <ChevronRight className="mt-2 size-4 shrink-0 text-muted" aria-hidden="true" />
      </Link>
    </li>
  );
}
