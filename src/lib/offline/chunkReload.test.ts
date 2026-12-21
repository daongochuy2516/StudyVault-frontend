import { describe, expect, it, vi } from 'vitest';
import {
  CHUNK_RELOAD_KEY,
  activateWaitingWorker,
  claimChunkReload,
  isChunkLoadError,
  type SwContainer,
} from './chunkReload';

function memory(): Pick<Storage, 'getItem' | 'setItem'> & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
  };
}

describe('isChunkLoadError', () => {
  it.each([
    'Failed to fetch dynamically imported module: https://x/assets/QuizPage-abc.js',
    'error loading dynamically imported module',
    'Importing a module script failed.',
    'Unable to preload CSS for /assets/math-abc.css',
    "'text/html' is not a valid JavaScript MIME type.",
  ])('nhận ra "%s"', (message) => {
    expect(isChunkLoadError(new TypeError(message))).toBe(true);
    expect(isChunkLoadError(message)).toBe(true);
  });

  it('bỏ qua lỗi khác', () => {
    expect(isChunkLoadError(new Error('not_found'))).toBe(false);
    expect(isChunkLoadError(new TypeError('Failed to fetch'))).toBe(false);
    expect(isChunkLoadError(null)).toBe(false);
    expect(isChunkLoadError(42)).toBe(false);
  });

  it('nhận ra theo tên lỗi (webpack-style ChunkLoadError)', () => {
    expect(isChunkLoadError({ name: 'ChunkLoadError', message: 'x' })).toBe(true);
  });
});

describe('claimChunkReload', () => {
  it('chỉ tải lại một lần trong 60 giây', () => {
    const storage = memory();
    expect(claimChunkReload({ storage, online: true, now: 1_000_000 })).toBe(true);
    expect(storage.data.get(CHUNK_RELOAD_KEY)).toBe('1000000');
    expect(claimChunkReload({ storage, online: true, now: 1_030_000 })).toBe(false);
    // Hết 60 giây (deploy mới khác trong cùng tab): được tải lại lần nữa.
    expect(claimChunkReload({ storage, online: true, now: 1_061_000 })).toBe(true);
  });

  it('mất mạng hoặc không có sessionStorage thì không tải lại', () => {
    expect(claimChunkReload({ storage: memory(), online: false, now: 1 })).toBe(false);
    expect(claimChunkReload({ storage: null, online: true, now: 1 })).toBe(false);
    const throwing = {
      getItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => {},
    };
    expect(claimChunkReload({ storage: throwing, online: true, now: 1 })).toBe(false);
  });
});

/** Worker giả: EventTarget có state và postMessage. */
function fakeWorker(state: ServiceWorkerState) {
  const worker = Object.assign(new EventTarget(), {
    state,
    postMessage: vi.fn<(message: unknown) => void>(),
  });
  return worker;
}

type FakeWorker = ReturnType<typeof fakeWorker>;
interface FakeReg {
  installing: FakeWorker | null;
  waiting: FakeWorker | null;
  update: () => Promise<void>;
}

function fakeContainer(reg: FakeReg) {
  const target = new EventTarget();
  const container = {
    getRegistration: async () => reg as unknown as ServiceWorkerRegistration,
    addEventListener: target.addEventListener.bind(target),
    removeEventListener: target.removeEventListener.bind(target),
  } as unknown as SwContainer;
  return { container, target };
}

describe('activateWaitingWorker (review W11)', () => {
  it('reg.update() xong mà worker mới còn đang cài: đợi cài xong rồi mới gửi SKIP_WAITING', async () => {
    const worker = fakeWorker('installing');
    const reg: FakeReg = { installing: worker, waiting: null, update: async () => {} };
    const { container, target } = fakeContainer(reg);
    worker.postMessage.mockImplementation(() => {
      queueMicrotask(() => target.dispatchEvent(new Event('controllerchange')));
    });

    const done = activateWaitingWorker(container);
    await new Promise((r) => setTimeout(r, 0));
    expect(worker.postMessage).not.toHaveBeenCalled();

    worker.state = 'installed';
    reg.installing = null;
    reg.waiting = worker;
    worker.dispatchEvent(new Event('statechange'));
    await done;
    expect(worker.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' });
  });

  it('có sẵn worker chờ: gửi SKIP_WAITING ngay; không có worker nào: không làm gì', async () => {
    const worker = fakeWorker('installed');
    const { container, target } = fakeContainer({
      installing: null,
      waiting: worker,
      update: async () => {},
    });
    worker.postMessage.mockImplementation(() =>
      target.dispatchEvent(new Event('controllerchange')),
    );
    await activateWaitingWorker(container);
    expect(worker.postMessage).toHaveBeenCalledTimes(1);

    const empty = fakeContainer({ installing: null, waiting: null, update: async () => {} });
    await expect(activateWaitingWorker(empty.container)).resolves.toBeUndefined();
    await expect(activateWaitingWorker(undefined)).resolves.toBeUndefined();
  });

  it('worker cài hỏng (redundant): không gửi gì', async () => {
    const worker = fakeWorker('installing');
    const reg: FakeReg = { installing: worker, waiting: null, update: async () => {} };
    const { container } = fakeContainer(reg);
    const done = activateWaitingWorker(container);
    await new Promise((r) => setTimeout(r, 0));
    worker.state = 'redundant';
    reg.installing = null;
    worker.dispatchEvent(new Event('statechange'));
    await done;
    expect(worker.postMessage).not.toHaveBeenCalled();
  });
});
