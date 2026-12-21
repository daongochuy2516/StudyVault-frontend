import { openDB, type IDBPDatabase } from 'idb';

/*
  Kho key → value cho bản lưu offline (P6-20, D-40). Ba bảng:
  - `quizzes`: `${danh tính}:${itemId}` → quiz (get_quiz_content đúng như server trả: practice hoặc
    questions) + ngữ cảnh mục.
  - `access`: `${danh tính}:${slug không gian}` → kết quả space_access + bảng slug mục → item.
  - `reveals` (v2, batch E): `${danh tính}:…` → đáp án / ref ảnh được mở sau khi nộp bài thi (FA:
    revealStore.ts, LRU, xoá khi đăng xuất). Không bao giờ chứa đáp án chưa được mở.
  Danh tính = uid của phiên (tài khoản hoặc ẩn danh) hoặc 'guest' khi không có phiên nào.
  Thật: IndexedDB (idb). Test: memoryStore(). Không có IndexedDB (jsdom, trình duyệt chặn): noopStore().
*/

export const OFFLINE_STORES = ['quizzes', 'access', 'reveals'] as const;
export type OfflineStoreName = (typeof OFFLINE_STORES)[number];

export interface OfflineStore {
  get(store: OfflineStoreName, key: string): Promise<unknown>;
  put(store: OfflineStoreName, key: string, value: unknown): Promise<void>;
  delete(store: OfflineStoreName, keys: readonly string[]): Promise<void>;
  /** Mọi key bắt đầu bằng `prefix` (chỉ key, không đọc value: quiz có thể nặng cả MB). */
  keys(store: OfflineStoreName, prefix: string): Promise<string[]>;
  /** Mọi cặp key / value bắt đầu bằng `prefix`. Chỉ dùng cho bảng nhẹ (`access`). */
  entries(store: OfflineStoreName, prefix: string): Promise<[string, unknown][]>;
}

export const OFFLINE_DB_NAME = 'studyvault';
/**
 * 2 (batch E, D-51): thêm `reveals`; nâng từ 1 xoá sạch `quizzes` (bản lưu get_quiz cũ có đáp án và
 * lời giải của mọi câu, kể cả quiz sau này thành quiz kín).
 */
export const OFFLINE_DB_VERSION = 2;

/** Phần của IDBDatabase / IDBTransaction mà upgradeOfflineDb cần (test dùng bản giả). */
export interface UpgradeTarget {
  objectStoreNames: { contains(name: string): boolean };
  createObjectStore(name: string): unknown;
}
export interface UpgradeTx {
  objectStore(name: string): { clear(): unknown };
}

/** Nâng cấp cấu trúc kho từ `oldVersion` (0 = DB mới) lên OFFLINE_DB_VERSION. */
export function upgradeOfflineDb(db: UpgradeTarget, oldVersion: number, tx: UpgradeTx): void {
  for (const store of OFFLINE_STORES) {
    if (!db.objectStoreNames.contains(store)) db.createObjectStore(store);
  }
  if (oldVersion >= 1 && oldVersion < 2) void tx.objectStore('quizzes').clear();
}

/** Kho trong bộ nhớ: test, và để đổi cách lưu mà không đụng logic (structuredClone như IndexedDB). */
export function memoryStore(): OfflineStore & {
  /** Key theo bảng. `reveals` chỉ có mặt khi không rỗng (so sánh gọn trong test). */
  dump(): { quizzes: string[]; access: string[]; reveals?: string[] };
} {
  const data: Record<OfflineStoreName, Map<string, unknown>> = {
    quizzes: new Map(),
    access: new Map(),
    reveals: new Map(),
  };
  const byPrefix = (store: OfflineStoreName, prefix: string) =>
    [...data[store].keys()].filter((k) => k.startsWith(prefix)).sort();
  return {
    get: async (store, key) => {
      const value = data[store].get(key);
      return value === undefined ? undefined : structuredClone(value);
    },
    put: async (store, key, value) => {
      data[store].set(key, structuredClone(value));
    },
    delete: async (store, keys) => {
      for (const key of keys) data[store].delete(key);
    },
    keys: async (store, prefix) => byPrefix(store, prefix),
    entries: async (store, prefix) =>
      byPrefix(store, prefix).map((k) => [k, structuredClone(data[store].get(k))]),
    dump: () => {
      const reveals = byPrefix('reveals', '');
      return {
        quizzes: byPrefix('quizzes', ''),
        access: byPrefix('access', ''),
        ...(reveals.length > 0 ? { reveals } : {}),
      };
    },
  };
}

/** Không lưu gì: môi trường không có IndexedDB. */
export function noopStore(): OfflineStore {
  return {
    get: async () => undefined,
    put: async () => {},
    delete: async () => {},
    keys: async () => [],
    entries: async () => [],
  };
}

function prefixRange(prefix: string): IDBKeyRange {
  // '\uffff' lớn hơn mọi ký tự trong uuid / slug: [prefix, prefix + '\uffff'] = mọi key có tiền tố.
  return IDBKeyRange.bound(prefix, `${prefix}\uffff`);
}

export function idbStore(name = OFFLINE_DB_NAME): OfflineStore {
  let dbPromise: Promise<IDBPDatabase> | null = null;
  const open = () => {
    dbPromise ??= openDB(name, OFFLINE_DB_VERSION, {
      upgrade(db, oldVersion, _newVersion, tx) {
        upgradeOfflineDb(db, oldVersion, tx as unknown as UpgradeTx);
      },
      // Tab khác mở bản DB mới hơn: đóng để nó nâng cấp được, lần sau mở lại.
      blocking(_current, _next, event) {
        (event.target as IDBDatabase).close();
        dbPromise = null;
      },
      terminated() {
        dbPromise = null;
      },
    }).catch((error: unknown) => {
      dbPromise = null;
      throw error;
    });
    return dbPromise;
  };
  return {
    get: async (store, key) => (await open()).get(store, key),
    put: async (store, key, value) => {
      await (await open()).put(store, value, key);
    },
    delete: async (store, keys) => {
      if (keys.length === 0) return;
      const tx = (await open()).transaction(store, 'readwrite');
      await Promise.all([...keys.map((k) => tx.store.delete(k)), tx.done]);
    },
    keys: async (store, prefix) =>
      ((await (await open()).getAllKeys(store, prefixRange(prefix))) as string[]).slice(),
    entries: async (store, prefix) => {
      const db = await open();
      const tx = db.transaction(store, 'readonly');
      const range = prefixRange(prefix);
      const [keys, values] = await Promise.all([
        tx.store.getAllKeys(range),
        tx.store.getAll(range),
        tx.done,
      ]);
      return keys.map((k, i) => [String(k), values[i]] as [string, unknown]);
    },
  };
}

/** IndexedDB nếu có, không thì kho rỗng (bản lưu offline chỉ là tiện ích, không bao giờ làm hỏng trang). */
export function defaultOfflineStore(): OfflineStore {
  return typeof indexedDB === 'undefined' ? noopStore() : idbStore();
}
