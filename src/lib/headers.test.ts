// @vitest-environment node
import { describe, expect, it } from 'vitest';
import netlify from '../../netlify.toml?raw';
import cloudflare from '../../public/_headers?raw';

// Hai nơi khai báo header: public/_headers (Cloudflare, bản chính, D-64) và netlify.toml (dự phòng).
const squash = (s: string) => s.replace(/\s+/g, ' ').trim();

describe('header bảo mật', () => {
  it('CSP trong _headers và netlify.toml giống nhau', () => {
    const a = /Content-Security-Policy: (.+)/.exec(cloudflare)?.[1];
    const b = /Content-Security-Policy = """([\s\S]*?)"""/.exec(netlify)?.[1];
    expect(a).toBeTruthy();
    expect(squash(a!)).toBe(squash(b!));
  });

  it('có HSTS (Netlify tự thêm, Cloudflare thì không)', () => {
    expect(cloudflare).toContain('\n  Strict-Transport-Security: max-age=31536000\n');
  });

  it('không dòng nào quá 2000 ký tự (giới hạn của Cloudflare)', () => {
    expect(Math.max(...cloudflare.split('\n').map((l) => l.length))).toBeLessThan(2000);
  });
});
