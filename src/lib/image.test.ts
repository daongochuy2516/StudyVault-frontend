import { afterEach, describe, expect, it, vi } from 'vitest';
import { fitWithin, resizeImageToWebp } from './image';

describe('fitWithin', () => {
  it('ảnh đã nhỏ giữ nguyên (không phóng to)', () => {
    expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 });
    expect(fitWithin(1600, 1600)).toEqual({ width: 1600, height: 1600 });
  });

  it('ảnh ngang thu theo chiều rộng', () => {
    expect(fitWithin(4000, 3000)).toEqual({ width: 1600, height: 1200 });
  });

  it('ảnh dọc thu theo chiều cao', () => {
    expect(fitWithin(3000, 4000, 1000)).toEqual({ width: 750, height: 1000 });
  });

  it('làm tròn và không về 0 px với ảnh rất dẹt', () => {
    expect(fitWithin(10000, 3, 1000)).toEqual({ width: 1000, height: 1 });
    expect(fitWithin(1601, 901)).toEqual({ width: 1600, height: 900 });
  });

  it('kích thước không hợp lệ thì ném lỗi', () => {
    expect(() => fitWithin(0, 10)).toThrow(RangeError);
    expect(() => fitWithin(10, -1)).toThrow(RangeError);
    expect(() => fitWithin(Number.NaN, 10)).toThrow(RangeError);
    expect(() => fitWithin(Number.POSITIVE_INFINITY, 10)).toThrow(RangeError);
  });
});

describe('resizeImageToWebp', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function stubBrowser(outputType: string) {
    const close = vi.fn<() => void>();
    const drawImage = vi.fn<(...args: unknown[]) => void>();
    const fillRect = vi.fn<(...args: number[]) => void>();
    const sizes: Array<[number, number]> = [];
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(async () => ({ width: 4000, height: 2000, close })),
    );
    class FakeOffscreenCanvas {
      constructor(width: number, height: number) {
        sizes.push([width, height]);
      }
      getContext() {
        return { drawImage, fillRect, imageSmoothingQuality: 'low' };
      }
      async convertToBlob({ type }: { type: string }) {
        // Giả lập trình duyệt không hỗ trợ WebP: trả PNG thay vì loại được yêu cầu.
        return new Blob(['x'], { type: type === 'image/webp' ? outputType : type });
      }
    }
    vi.stubGlobal('OffscreenCanvas', FakeOffscreenCanvas);
    return { close, drawImage, fillRect, sizes };
  }

  it('file không phải ảnh thì ném not_an_image', async () => {
    await expect(resizeImageToWebp(new Blob(['abc'], { type: 'text/plain' }))).rejects.toThrow(
      'not_an_image',
    );
  });

  it('ảnh không giải mã được thì ném not_an_image', async () => {
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(async () => {
        throw new DOMException('bad', 'InvalidStateError');
      }),
    );
    await expect(resizeImageToWebp(new Blob(['x'], { type: 'image/png' }))).rejects.toThrow(
      'not_an_image',
    );
  });

  it('thu nhỏ và xuất WebP, giải phóng bitmap', async () => {
    const { close, drawImage, sizes, fillRect } = stubBrowser('image/webp');
    const out = await resizeImageToWebp(new Blob(['x'], { type: 'image/jpeg' }));
    expect(out.type).toBe('image/webp');
    expect(sizes).toEqual([[1600, 800]]);
    expect(drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 1600, 800);
    expect(fillRect).not.toHaveBeenCalled();
    expect(close).toHaveBeenCalledOnce();
  });

  it('không hỗ trợ WebP thì lót nền trắng và xuất JPEG', async () => {
    const { fillRect, close } = stubBrowser('image/png');
    const out = await resizeImageToWebp(new Blob(['x'], { type: 'image/png' }), 1000);
    expect(out.type).toBe('image/jpeg');
    expect(fillRect).toHaveBeenCalledWith(0, 0, 1000, 500);
    expect(close).toHaveBeenCalledOnce();
  });
});
