import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../api/errors';
import { itemFileKind, validateItemFile } from '../../../api/itemFiles';
import {
  countPdfPages,
  declaredCharset,
  findRelativeRefs,
  isNonUtf8,
  sameSpaceDuplicates,
} from './fileChecks';

const loadPdf = vi.hoisted(() =>
  vi.fn<(src: string) => { promise: Promise<{ numPages: number }>; destroy: () => void }>(),
);
vi.mock('../../../components/pdf/pdfjs', () => ({ loadPdf }));

describe('findRelativeRefs', () => {
  it('bắt src / href / url() / @import tương đối, bỏ URL tuyệt đối, data:, neo, //host', () => {
    const html = `<!doctype html><html><head>
      <link rel="stylesheet" href="style.css">
      <link rel="icon" href="https://cdn.example/x.ico">
      <script src='app.js'></script>
      <style>@import "theme.css"; body { background: url(img/bg.png) } .a { background: url("data:image/png;base64,AAA") }</style>
    </head><body>
      <img src=photo.jpg srcset="a.png 1x, b.png 2x"><img src="//cdn.example/y.png">
      <a href="#muc-2">Mục 2</a> <a href="mailto:a@b.c">thư</a> <a href="/tuyet-doi.html">gốc</a>
      <video poster="poster.webp"></video>
    </body></html>`;
    expect(findRelativeRefs(html, 50)).toEqual([
      'style.css',
      'app.js',
      'photo.jpg',
      'a.png',
      'b.png',
      '/tuyet-doi.html',
      'poster.webp',
      'img/bg.png',
      'theme.css',
    ]);
  });

  it('không tính chuỗi trong script nội tuyến và chú thích; không trùng; có giới hạn', () => {
    const html = `<!-- <img src="cu.png"> --><script>const s = '<img src="x.png">';</script>
      <img src="a.png"><img src="a.png"><img src="b.png"><img src="c.png">`;
    expect(findRelativeRefs(html)).toEqual(['a.png', 'b.png', 'c.png']);
    expect(findRelativeRefs(html, 2)).toEqual(['a.png', 'b.png']);
  });

  it('trang tự chứa thì không có gì', () => {
    expect(
      findRelativeRefs(
        '<html><style>p{color:red}</style><img src="data:image/png;base64,AA"></html>',
      ),
    ).toEqual([]);
  });
});

describe('bảng mã', () => {
  it('đọc <meta charset> và content="…charset=…"', () => {
    expect(declaredCharset('<meta charset="UTF-8">')).toBe('utf-8');
    expect(
      declaredCharset('<meta http-equiv="Content-Type" content="text/html; charset=windows-1258">'),
    ).toBe('windows-1258');
    expect(declaredCharset('<p>không khai</p>')).toBeNull();
    expect(isNonUtf8('<meta charset=windows-1258>')).toBe(true);
    expect(isNonUtf8('<meta charset="utf8">')).toBe(false);
    expect(isNonUtf8('<p></p>')).toBe(false);
  });
});

describe('sameSpaceDuplicates', () => {
  it('chỉ giữ mục khác trong cùng không gian', () => {
    const dup = (item_id: string, space_id: string) => ({
      item_id,
      space_id,
      original_name: null,
      title: item_id,
      slug: item_id,
    });
    expect(
      sameSpaceDuplicates([dup('a', 'sp1'), dup('b', 'sp2'), dup('me', 'sp1')], 'sp1', 'me'),
    ).toEqual([dup('a', 'sp1')]);
    expect(sameSpaceDuplicates(undefined, 'sp1', null)).toEqual([]);
  });
});

describe('kiểm loại / cỡ trước khi upload (src/api/itemFiles)', () => {
  const blob = (size: number, type: string) => {
    const b = new Blob(['x'], { type });
    Object.defineProperty(b, 'size', { value: size });
    return b;
  };

  it('nhận theo MIME, thiếu MIME thì theo đuôi', () => {
    expect(itemFileKind(blob(10, 'application/pdf'))).toBe('pdf');
    expect(itemFileKind(blob(10, ''), 'Trang.HTM')).toBe('html');
    expect(itemFileKind(blob(10, 'image/png'), 'a.pdf')).toBeNull();
  });

  it('PDF ≤ 50 MB, HTML ≤ 10 MB, sai loại / rỗng bị chặn', () => {
    expect(() => validateItemFile('pdf', blob(50 * 1024 * 1024, 'application/pdf'))).not.toThrow();
    const code = (fn: () => void) => {
      try {
        fn();
      } catch (e) {
        return e instanceof ApiError ? e.code : 'other';
      }
      return null;
    };
    expect(code(() => validateItemFile('pdf', blob(50 * 1024 * 1024 + 1, 'application/pdf')))).toBe(
      'too_large',
    );
    expect(code(() => validateItemFile('html', blob(10 * 1024 * 1024 + 1, 'text/html')))).toBe(
      'too_large',
    );
    expect(code(() => validateItemFile('html', blob(10, 'application/pdf')))).toBe(
      'unsupported_type',
    );
    expect(code(() => validateItemFile('pdf', blob(0, 'application/pdf')))).toBe('invalid_file');
  });
});

describe('countPdfPages', () => {
  const create = URL.createObjectURL;
  const revoke = URL.revokeObjectURL;
  afterEach(() => {
    URL.createObjectURL = create;
    URL.revokeObjectURL = revoke;
    loadPdf.mockReset();
  });

  it('đếm bằng pdf.js qua blob: URL rồi giải phóng', async () => {
    URL.createObjectURL = vi.fn<(obj: Blob | MediaSource) => string>(() => 'blob:x');
    URL.revokeObjectURL = vi.fn<(url: string) => void>();
    const destroy = vi.fn<() => void>();
    loadPdf.mockReturnValue({ promise: Promise.resolve({ numPages: 37 }), destroy });
    expect(await countPdfPages(new Blob(['%PDF']))).toBe(37);
    expect(loadPdf).toHaveBeenCalledWith('blob:x');
    expect(destroy).toHaveBeenCalled();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:x');
  });

  it('PDF có mật khẩu / hỏng → null (vẫn cho upload)', async () => {
    URL.createObjectURL = vi.fn<(obj: Blob | MediaSource) => string>(() => 'blob:y');
    URL.revokeObjectURL = vi.fn<(url: string) => void>();
    loadPdf.mockReturnValue({
      promise: Promise.reject(new Error('PasswordException')),
      destroy: vi.fn<() => void>(),
    });
    expect(await countPdfPages(new Blob(['%PDF']))).toBeNull();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:y');
  });
});
