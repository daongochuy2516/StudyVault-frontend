import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resizeImageToWebp } from '../../../lib/image';
import { COVER_GIF_MAX_BYTES, prepareCover } from './coverUpload';

vi.mock('../../../lib/image', () => ({ resizeImageToWebp: vi.fn<typeof resizeImageToWebp>() }));
const resize = vi.mocked(resizeImageToWebp);

const gif = (size = 20, type = 'image/gif') => {
  const bytes = new Uint8Array(size);
  bytes.set(new TextEncoder().encode('GIF89a'));
  return new File([bytes], 'bia.gif', { type });
};

describe('prepareCover', () => {
  beforeEach(() => {
    resize.mockReset();
  });

  it('GIF giữ nguyên file gốc, không qua canvas', async () => {
    const file = gif();
    const out = await prepareCover(file);
    expect(out.ext).toBe('gif');
    expect(out.blob).toBe(file);
    expect(resize).not.toHaveBeenCalled();
  });

  it('GIF mang MIME sai vẫn nhận ra và được gắn lại image/gif', async () => {
    const out = await prepareCover(gif(20, 'image/png'));
    expect(out.ext).toBe('gif');
    expect(out.blob.type).toBe('image/gif');
    expect(out.blob.size).toBe(20);
  });

  it('GIF đúng 3 MB thì nhận, quá thì từ chối', async () => {
    await expect(prepareCover(gif(COVER_GIF_MAX_BYTES))).resolves.toMatchObject({ ext: 'gif' });
    await expect(prepareCover(gif(COVER_GIF_MAX_BYTES + 1))).rejects.toThrow('gif_too_large');
  });

  it('ảnh tĩnh, kể cả file chỉ mang đuôi .gif, vẫn được mã hoá lại', async () => {
    resize.mockResolvedValueOnce(new Blob(['w'], { type: 'image/webp' }));
    expect((await prepareCover(new File(['x'], 'a.gif', { type: 'image/gif' }))).ext).toBe('webp');
    resize.mockResolvedValueOnce(new Blob(['j'], { type: 'image/jpeg' }));
    expect((await prepareCover(new File(['x'], 'a.png', { type: 'image/png' }))).ext).toBe('jpg');
  });

  it('file không phải ảnh: chuyển tiếp lỗi', async () => {
    resize.mockRejectedValueOnce(new Error('not_an_image'));
    await expect(prepareCover(new File(['x'], 'a.txt'))).rejects.toThrow('not_an_image');
  });
});
