import { describe, expect, it } from 'vitest';
import { memoryStore, OFFLINE_DB_VERSION, OFFLINE_STORES, upgradeOfflineDb } from './store';

function fakeDb(existing: string[]) {
  const stores = new Set(existing);
  const cleared: string[] = [];
  return {
    db: {
      objectStoreNames: { contains: (n: string) => stores.has(n) },
      createObjectStore: (n: string) => stores.add(n),
    },
    tx: { objectStore: (n: string) => ({ clear: () => cleared.push(n) }) },
    stores,
    cleared,
  };
}

describe('upgradeOfflineDb', () => {
  it('phiên bản 2 có bảng reveals', () => {
    expect(OFFLINE_DB_VERSION).toBe(2);
    expect(OFFLINE_STORES).toContain('reveals');
  });

  it('DB mới: tạo đủ bảng, không xoá gì', () => {
    const f = fakeDb([]);
    upgradeOfflineDb(f.db, 0, f.tx);
    expect([...f.stores].sort()).toEqual(['access', 'quizzes', 'reveals']);
    expect(f.cleared).toEqual([]);
  });

  it('từ v1: thêm reveals và xoá bản lưu quiz cũ (có đáp án), giữ access', () => {
    const f = fakeDb(['quizzes', 'access']);
    upgradeOfflineDb(f.db, 1, f.tx);
    expect(f.stores.has('reveals')).toBe(true);
    expect(f.cleared).toEqual(['quizzes']);
  });
});

describe('memoryStore', () => {
  it('reveals là bảng riêng; dump chỉ ghi reveals khi có', async () => {
    const store = memoryStore();
    expect(store.dump()).toEqual({ quizzes: [], access: [] });
    await store.put('reveals', 'u:q', { a: 1 });
    expect(await store.get('quizzes', 'u:q')).toBeUndefined();
    expect(store.dump()).toEqual({ quizzes: [], access: [], reveals: ['u:q'] });
  });
});
