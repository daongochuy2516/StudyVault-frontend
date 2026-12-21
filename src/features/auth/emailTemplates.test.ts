import { describe, expect, it } from 'vitest';
import confirmation from '../../../public/email-templates/confirmation.html?raw';
import invite from '../../../public/email-templates/invite.html?raw';
import magicLink from '../../../public/email-templates/magic-link.html?raw';
import recovery from '../../../public/email-templates/recovery.html?raw';

// Mẫu thư GoTrue (D-48) trỏ về /auth/confirm của app với token_hash (10 §4b, D-58), không dùng
// {{ .ConfirmationURL }} (mở là GoTrue đăng nhập ngay, không qua bước bấm xác nhận).
const TEMPLATES: Array<[string, string, string]> = [
  ['confirmation.html', confirmation, 'signup'],
  ['invite.html', invite, 'invite'],
  ['magic-link.html', magicLink, 'magiclink'],
  ['recovery.html', recovery, 'recovery'],
];

function hrefs(html: string): string[] {
  return [...html.matchAll(/href="([^"]*)"/g)].map((m) => m[1]!.replace(/&amp;/g, '&'));
}

describe('mẫu thư: link mang token_hash về /auth/confirm', () => {
  it.each(TEMPLATES)('%s', (_name, html, type) => {
    const body = html.replace(/<!--[\s\S]*?-->/g, '');
    expect(body).not.toContain('.ConfirmationURL');
    const links = hrefs(body);
    expect(links).toHaveLength(1);
    const url = links[0]!;
    expect(url.startsWith('{{ .SiteURL }}/auth/confirm?')).toBe(true);
    const params = new URLSearchParams(url.slice(url.indexOf('?') + 1));
    expect(params.get('token_hash')).toBe('{{ .TokenHash }}');
    expect(params.get('type')).toBe(type);
    // Email đích: app hiện trước khi bấm và so sau verifyOtp (chặn link do người khác gửi).
    expect(params.get('email')).toBe('{{ .Email | urlquery }}');
    // Mọi biến trong query đều mã hoá (`&`, `#`, `+` trong giá trị không cắt / đổi link).
    for (const m of url.matchAll(/\{\{([^}]*)\}\}/g)) {
      const name = m[1]!.trim();
      if (name === '.SiteURL' || name === '.TokenHash') continue;
      expect(name, `${_name}: ${name}`).toMatch(/\| urlquery$/);
    }
    // Bản chép tay (khi nút không bấm được) là đúng link đó, trên một dòng.
    expect(body.replace(/&amp;/g, '&')).toContain(`>${url}</span`);
  });

  it('link mời / đặt mật khẩu không mang next (app chọn trang theo loại link)', () => {
    for (const html of [invite, recovery]) expect(hrefs(html)[0]).not.toContain('next=');
    for (const html of [confirmation, magicLink])
      expect(hrefs(html)[0]).toContain('&next={{ .RedirectTo | urlquery }}');
  });
});
