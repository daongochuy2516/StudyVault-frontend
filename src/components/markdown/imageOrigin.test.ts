import { describe, expect, it } from 'vitest';
import { FILES_BASE_URL } from '../../api/files';
import { FILES_IMAGE_ORIGIN, isAllowedImageUrl } from './imageOrigin';

describe('isAllowedImageUrl (nguồn ảnh CSP img-src cho phép)', () => {
  it('khớp FILES_BASE_URL của api/files', () => {
    expect(FILES_IMAGE_ORIGIN).toBe(new URL(FILES_BASE_URL).origin);
  });

  it('cho phép data:, blob:, đường dẫn cùng trang, chính origin, Worker file', () => {
    expect(isAllowedImageUrl('data:image/png;base64,AAAA')).toBe(true);
    expect(isAllowedImageUrl('blob:http://localhost/abc')).toBe(true);
    expect(isAllowedImageUrl('/icons/a.png')).toBe(true);
    expect(isAllowedImageUrl(`${window.location.origin}/a.png`)).toBe(true);
    expect(isAllowedImageUrl(`${FILES_IMAGE_ORIGIN}/content/x.png?sig=1`)).toBe(true);
  });

  it('chặn máy chủ ngoài và //host', () => {
    expect(isAllowedImageUrl('https://evil.example/a.png')).toBe(false);
    expect(isAllowedImageUrl('//evil.example/a.png')).toBe(false);
    expect(isAllowedImageUrl('https://stvfiles.daongochuy.qzz.io.evil.example/a.png')).toBe(false);
  });
});
