import { describe, expect, it, vi } from 'vitest';
import { lazyChunk } from './lazyChunk';

describe('lazyChunk', () => {
  it('cùng một promise mỗi lần gọi, đánh dấu fulfilled khi xong (use() trả đồng bộ)', async () => {
    const load = vi.fn<() => Promise<{ a: number }>>().mockResolvedValue({ a: 1 });
    const get = lazyChunk(load);
    const p = get();
    expect(get()).toBe(p);
    await p;
    await Promise.resolve();
    expect(p).toMatchObject({ status: 'fulfilled', value: { a: 1 } });
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('tải hỏng thì null, không thử lại', async () => {
    const load = vi.fn<() => Promise<never>>().mockRejectedValue(new Error('chunk'));
    const get = lazyChunk(load);
    expect(await get()).toBeNull();
    await Promise.resolve();
    expect(get()).toMatchObject({ status: 'fulfilled', value: null });
    expect(load).toHaveBeenCalledTimes(1);
  });
});
