import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../api/errors';
import {
  IMAGE_MAX_SIDE,
  filesFromTransfer,
  imageDecision,
  prepareAsset,
  suggestAssetName,
  withExtension,
} from './imageUpload';

type Resize = (file: Blob, max: number, quality: number) => Promise<Blob>;

const MiB = 1024 * 1024;

function file(name: string, type: string, size = 10) {
  return new File([new Uint8Array(size)], name, { type });
}

describe('imageDecision', () => {
  it('ảnh thường mã hoá lại, GIF giữ nguyên, PDF chỉ nhận ở trình quản lý asset', () => {
    expect(imageDecision('image/png')).toBe('convert');
    expect(imageDecision('image/jpeg')).toBe('convert');
    expect(imageDecision('image/avif')).toBe('convert');
    expect(imageDecision('image/gif')).toBe('keep');
    expect(imageDecision('application/pdf')).toBe('reject');
    expect(imageDecision('application/pdf', true)).toBe('keep');
    expect(imageDecision(null)).toBe('reject');
  });
});

describe('tên asset', () => {
  it('đổi đuôi theo loại sau khi mã hoá, tên luôn hợp lệ', () => {
    expect(withExtension('so-do-1.png', 'webp')).toBe('so-do-1.webp');
    expect(withExtension('anh', 'gif')).toBe('anh.gif');
    expect(withExtension('x.', 'webp')).toBe('x.webp');
    expect(withExtension(`${'a'.repeat(130)}.png`, 'webp')).toHaveLength(120);
  });

  it('theo tên file (bỏ dấu, chữ thường); ảnh dán từ clipboard là "anh"; trùng thì -2, -3', () => {
    expect(suggestAssetName('Sơ đồ 1.PNG', 'image/webp', [])).toBe('so-do-1.webp');
    expect(suggestAssetName('image.png', 'image/webp', [])).toBe('anh.webp');
    expect(suggestAssetName('', 'image/jpeg', [])).toBe('anh.jpg');
    expect(suggestAssetName('image.png', 'image/webp', ['anh.webp', 'anh-2.webp'])).toBe(
      'anh-3.webp',
    );
  });
});

describe('prepareAsset', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('thu nhỏ về ≤ 2000 px và lấy WebP từ bộ thu nhỏ', async () => {
    const resize = vi.fn<Resize>(async () => new Blob(['webp'], { type: 'image/webp' }));
    const out = await prepareAsset(file('Hình 2.jpg', 'image/jpeg'), { taken: [], resize });
    expect(resize).toHaveBeenCalledWith(expect.any(File), IMAGE_MAX_SIDE, expect.any(Number));
    expect(out).toMatchObject({ name: 'hinh-2.webp', mime: 'image/webp', converted: true });
  });

  it('canvas thật (giả lập): ảnh 4000×3000 thành 2000×1500 WebP', async () => {
    const sizes: [number, number][] = [];
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(async () => ({ width: 4000, height: 3000, close: () => undefined })),
    );
    vi.stubGlobal(
      'OffscreenCanvas',
      class {
        constructor(w: number, h: number) {
          sizes.push([w, h]);
        }
        getContext() {
          return { drawImage: () => undefined, fillRect: () => undefined };
        }
        async convertToBlob({ type }: { type: string }) {
          return new Blob(['x'], { type });
        }
      },
    );
    const out = await prepareAsset(file('a.png', 'image/png'), { taken: [] });
    expect(sizes).toEqual([[2000, 1500]]);
    expect(out.mime).toBe('image/webp');
    expect(out.name).toBe('a.webp');
  });

  it('trình duyệt không xuất được WebP: dùng JPEG, đuôi .jpg', async () => {
    const resize = vi.fn<Resize>(async () => new Blob(['j'], { type: 'image/jpeg' }));
    const out = await prepareAsset(file('a.png', 'image/png'), { taken: [], resize });
    expect(out).toMatchObject({ name: 'a.jpg', mime: 'image/jpeg' });
  });

  it('GIF giữ nguyên (ảnh động), không gọi bộ thu nhỏ', async () => {
    const resize = vi.fn<Resize>(async () => new Blob(['x'], { type: 'image/webp' }));
    const gif = file('dong.gif', 'image/gif');
    const out = await prepareAsset(gif, { taken: [], resize });
    expect(resize).not.toHaveBeenCalled();
    expect(out.blob).toBe(gif);
    expect(out).toMatchObject({ name: 'dong.gif', converted: false });
  });

  it('không giải mã được thì upload file gốc (nếu loại và cỡ hợp lệ)', async () => {
    const resize = vi.fn<Resize>(async () => {
      throw new Error('not_an_image');
    });
    const avif = file('x.avif', 'image/avif');
    const out = await prepareAsset(avif, { taken: [], resize });
    expect(out.blob).toBe(avif);
    expect(out.name).toBe('x.avif');
  });

  it('vẫn > 10 MiB sau khi thu nhỏ thì từ chối (too_large)', async () => {
    const resize = vi.fn<Resize>(
      async () => new Blob([new Uint8Array(10 * MiB + 1)], { type: 'image/webp' }),
    );
    await expect(
      prepareAsset(file('to.png', 'image/png'), { taken: [], resize }),
    ).rejects.toMatchObject({ code: 'too_large' });
    await expect(
      prepareAsset(file('to.gif', 'image/gif', 10 * MiB + 1), { taken: [] }),
    ).rejects.toMatchObject({ code: 'too_large' });
  });

  it('loại không nhận thì unsupported_type; PDF chỉ khi allowPdf', async () => {
    await expect(
      prepareAsset(file('a.svg', 'image/svg+xml'), { taken: [] }),
    ).rejects.toBeInstanceOf(ApiError);
    await expect(
      prepareAsset(file('a.pdf', 'application/pdf'), { taken: [] }),
    ).rejects.toMatchObject({ code: 'unsupported_type' });
    const pdf = await prepareAsset(file('De thi.pdf', 'application/pdf'), {
      taken: [],
      allowPdf: true,
    });
    expect(pdf).toMatchObject({ name: 'de-thi.pdf', mime: 'application/pdf', converted: false });
  });

  it('tên không trùng với tên đã có / đang tải', async () => {
    const resize = vi.fn<Resize>(async () => new Blob(['w'], { type: 'image/webp' }));
    const out = await prepareAsset(file('image.png', 'image/png'), {
      taken: ['anh.webp'],
      resize,
    });
    expect(out.name).toBe('anh-2.webp');
  });
});

it('filesFromTransfer lấy file từ files, thiếu thì từ items', () => {
  const f = file('a.png', 'image/png');
  expect(filesFromTransfer(null)).toEqual([]);
  expect(filesFromTransfer({ files: [f], items: [] } as unknown as DataTransfer)).toEqual([f]);
  const items = [
    { kind: 'string', getAsFile: () => null },
    { kind: 'file', getAsFile: () => f },
  ];
  expect(filesFromTransfer({ files: [], items } as unknown as DataTransfer)).toEqual([f]);
});
