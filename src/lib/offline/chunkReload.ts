/*
  Mỗi lần deploy thay toàn bộ file: bản mới lên thì chunk cũ (assets/<tên>-<hash>.js) không còn, tab
  đang mở bản cũ bấm sang trang lazy sẽ lỗi "Failed to fetch dynamically imported module" (máy chủ
  trả 404, bản dự phòng trên Netlify trả index.html → lỗi MIME). Cách chữa: tải lại trang một lần để lấy bản mới.
  Chặn vòng lặp bằng sessionStorage: trong 60 giây chỉ tải lại một lần.
*/

export const CHUNK_RELOAD_KEY = 'sv:chunk-reload';
const GUARD_MS = 60_000;

const CHUNK_ERROR =
  /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed|Unable to preload CSS|ChunkLoadError|Loading chunk [\w-]+ failed|is not a valid JavaScript MIME type/i;

/** Lỗi do tải chunk lazy thất bại (các trình duyệt báo khác nhau). */
export function isChunkLoadError(error: unknown): boolean {
  if (!error) return false;
  if (typeof error === 'string') return CHUNK_ERROR.test(error);
  if (typeof error === 'object') {
    const e = error as { name?: unknown; message?: unknown };
    return (
      (typeof e.name === 'string' && CHUNK_ERROR.test(e.name)) ||
      (typeof e.message === 'string' && CHUNK_ERROR.test(e.message))
    );
  }
  return false;
}

export interface ReloadEnv {
  storage: Pick<Storage, 'getItem' | 'setItem'> | null;
  online: boolean;
  now: number;
}

/** Có nên tải lại không (và ghi dấu nếu có). Mất mạng thì tải lại cũng không lấy được bản mới. */
export function claimChunkReload(env: ReloadEnv): boolean {
  if (!env.online || !env.storage) return false;
  try {
    const last = Number(env.storage.getItem(CHUNK_RELOAD_KEY));
    if (Number.isFinite(last) && last > 0 && env.now - last < GUARD_MS) return false;
    env.storage.setItem(CHUNK_RELOAD_KEY, String(env.now));
    return true;
  } catch {
    return false;
  }
}

function sessionStore(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

/** Phần của navigator.serviceWorker cần ở đây (test thay bằng bản giả). */
export type SwContainer = Pick<
  ServiceWorkerContainer,
  'getRegistration' | 'addEventListener' | 'removeEventListener'
>;

const INSTALL_WAIT_MS = 5000;
const CONTROL_WAIT_MS = 3000;

/** Worker đang cài (reg.update() trả về trước khi cài xong): đợi tới 'installed' hoặc hết giờ. */
function waitInstalled(worker: ServiceWorker, ms: number): Promise<void> {
  if (worker.state !== 'installing') return Promise.resolve();
  return new Promise<void>((resolve) => {
    const done = () => {
      window.clearTimeout(timer);
      worker.removeEventListener('statechange', onChange);
      resolve();
    };
    const onChange = () => {
      if (worker.state !== 'installing') done();
    };
    const timer = window.setTimeout(done, ms);
    worker.addEventListener('statechange', onChange);
  });
}

/**
 * Service worker mới đang chờ (registerType 'prompt'): cho nó chạy ngay trước khi tải lại, nếu
 * không trang tải lại vẫn lấy vỏ app cũ từ precache và lại trỏ tới chunk đã mất. reg.update() chỉ
 * đợi tải xong sw.js, worker mới còn đang cài (precache) nên phải đợi nó tới 'installed'.
 */
export async function activateWaitingWorker(
  container: SwContainer | undefined = 'serviceWorker' in navigator
    ? navigator.serviceWorker
    : undefined,
): Promise<void> {
  if (!container) return;
  const reg = await container.getRegistration();
  if (!reg) return;
  await reg.update().catch(() => undefined);
  if (!reg.waiting && reg.installing) await waitInstalled(reg.installing, INSTALL_WAIT_MS);
  const waiting = reg.waiting;
  if (!waiting) return;
  await new Promise<void>((resolve) => {
    const done = () => {
      window.clearTimeout(timer);
      container.removeEventListener('controllerchange', done);
      resolve();
    };
    const timer = window.setTimeout(done, CONTROL_WAIT_MS);
    container.addEventListener('controllerchange', done);
    waiting.postMessage({ type: 'SKIP_WAITING' });
  });
}

/** Tải lại một lần khi gặp lỗi chunk; true nếu đã bắt đầu tải lại. */
export function reloadForChunkError(error: unknown): boolean {
  if (!isChunkLoadError(error)) return false;
  if (!claimChunkReload({ storage: sessionStore(), online: navigator.onLine, now: Date.now() })) {
    return false;
  }
  void activateWaitingWorker()
    .catch(() => undefined)
    .finally(() => window.location.reload());
  return true;
}

/**
 * Tải lại chắc chắn lấy bản mới (nút "Tải lại" ở trang lỗi): gỡ service worker để lần tải này đi
 * thẳng ra mạng thay vì lấy vỏ app cũ từ precache. PwaUpdater đăng ký lại sau khi trang mở.
 */
export async function hardReload(): Promise<void> {
  try {
    const regs =
      'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistrations() : [];
    await Promise.all(regs.map((r) => r.unregister().catch(() => false)));
  } catch {
    // bỏ qua: vẫn tải lại
  }
  window.location.reload();
}

/** Gắn một lần trong main.tsx: lỗi preload của Vite + promise bị từ chối không ai bắt. */
export function installChunkReloadHandler(): void {
  window.addEventListener('vite:preloadError', (event) => {
    const payload = (event as Event & { payload?: unknown }).payload;
    if (reloadForChunkError(payload ?? 'Failed to fetch dynamically imported module')) {
      event.preventDefault();
    }
  });
  window.addEventListener('unhandledrejection', (event) => {
    if (reloadForChunkError(event.reason)) event.preventDefault();
  });
}
