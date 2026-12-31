import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GUEST_MAX_BYTES, prepareForAccount, prepareForGuest } from './prepare';

const h = vi.hoisted(() => ({
  sizes: [] as (number | Error)[],
  calls: [] as [number, number][],
}));
vi.mock('../../lib/image', () => ({
  resizeImageToWebp: async (_file: Blob, max: number, quality: number) => {
    h.calls.push([max, quality]);
    const next = h.sizes.shift() ?? 10;
    if (next instanceof Error) throw next;
    return new Blob([new Uint8Array(next)], { type: 'image/webp' });
  },
}));

beforeEach(() => {
  h.sizes = [];
  h.calls = [];
});
const file = new Blob(['x'], { type: 'image/png' });

describe('nén ảnh hình nền', () => {
  it('khách: hạ dần tới khi vừa localStorage, trả data URL', async () => {
    h.sizes = [GUEST_MAX_BYTES + 1, GUEST_MAX_BYTES + 1, 12];
    expect(await prepareForGuest(file)).toMatch(/^data:image\/webp;base64,/);
    expect(h.calls).toHaveLength(3);
    const quality = h.calls.map(([max, q]) => max * q);
    expect(quality).toEqual([...quality].sort((a, b) => b - a));
  });

  it('thành viên: ảnh vừa ngay lần đầu thì không nén thêm', async () => {
    expect((await prepareForAccount(file)).type).toBe('image/webp');
    expect(h.calls).toEqual([[2560, 0.85]]);
  });

  it('nén hết mức vẫn quá cỡ thì too_large', async () => {
    h.sizes = Array.from({ length: 9 }, () => GUEST_MAX_BYTES + 1);
    await expect(prepareForGuest(file)).rejects.toMatchObject({ code: 'too_large' });
  });

  it('không phải ảnh thì not_an_image', async () => {
    h.sizes = [new Error('not_an_image')];
    await expect(prepareForAccount(file)).rejects.toMatchObject({ code: 'not_an_image' });
  });
});
