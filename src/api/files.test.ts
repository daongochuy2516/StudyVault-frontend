import { beforeEach, describe, expect, it, vi } from 'vitest';
import { contentPath, sha256Hex, withType } from './content';
import { deleteFiles, deleteFilesQuietly, signDownloads } from './files';

const fn = vi.hoisted(() => ({
  invoke: vi.fn<(name: string, body: Record<string, unknown>) => Promise<unknown>>(
    async (_name, body) => {
      if (body.action === 'sign-download') {
        const paths = body.paths as string[];
        return { urls: Object.fromEntries(paths.map((p) => [p, `u:${p}`])), expiresIn: 3600 };
      }
      return { deleted: (body.paths as string[]).length };
    },
  ),
}));
vi.mock('./functions', () => ({ invokeFunction: fn.invoke }));

beforeEach(() => {
  fn.invoke.mockClear();
});

describe('signDownloads', () => {
  it('chia lô 200 đường dẫn, bỏ trùng, gộp kết quả', async () => {
    const paths = Array.from({ length: 450 }, (_, i) => `s/i/${i}.png`);
    const urls = await signDownloads([...paths, 's/i/0.png'], 'tai.pdf');
    expect(fn.invoke.mock.calls.map(([, b]) => (b.paths as string[]).length)).toEqual([
      200, 200, 50,
    ]);
    expect(fn.invoke.mock.calls[0]?.[1]).toMatchObject({
      action: 'sign-download',
      download: 'tai.pdf',
    });
    expect(Object.keys(urls)).toHaveLength(450);
    expect(urls['s/i/449.png']).toBe('u:s/i/449.png');
  });

  it('danh sách rỗng → không gọi', async () => {
    expect(await signDownloads([])).toEqual({});
    expect(fn.invoke).not.toHaveBeenCalled();
  });
});

describe('deleteFiles', () => {
  it('chia lô 100', async () => {
    await deleteFiles(
      'content',
      Array.from({ length: 250 }, (_, i) => `s/i/${i}`),
    );
    expect(fn.invoke.mock.calls.map(([, b]) => (b.paths as string[]).length)).toEqual([
      100, 100, 50,
    ]);
  });

  it('deleteFilesQuietly nuốt lỗi', async () => {
    fn.invoke.mockRejectedValueOnce(new Error('x'));
    expect(await deleteFilesQuietly('content', ['s/i/a'])).toBe(false);
    expect(await deleteFilesQuietly('content', ['s/i/a'])).toBe(true);
  });
});

describe('content helpers', () => {
  it('contentPath đúng ba đoạn, tên đã làm sạch', () => {
    expect(contentPath('S', null, 'Ảnh 1.PNG')).toMatch(/^S\/_shared\/[0-9a-f-]{36}-anh-1\.png$/);
    expect(contentPath('S', 'I', 'x.pdf')).toMatch(/^S\/I\/[0-9a-f-]{36}-x\.pdf$/);
  });

  it('sha256Hex', async () => {
    expect(await sha256Hex(new Blob(['abc']))).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });

  it('withType giữ nguyên Blob đúng type, đổi type khi khác', () => {
    const b = new Blob(['x'], { type: 'image/png' });
    expect(withType(b, 'image/png')).toBe(b);
    expect(withType(new Blob(['x']), 'text/html').type).toBe('text/html');
  });
});
