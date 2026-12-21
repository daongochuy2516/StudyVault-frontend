import { describe, expect, it } from 'vitest';
import {
  confirmDestination,
  confirmFromState,
  parseConfirmParams,
  safeEmail,
  safeNext,
  sameEmail,
} from './confirmLink';

const ORIGIN = 'https://sv.test';
const HASH = 'a3f1c0de9b8e7d6c5b4a39281706f5e4d3c2b1a0f9e8d7c6b5a49382';
const EMAIL = 'moi@vidu.vn';
const Q_EMAIL = `&email=${encodeURIComponent(EMAIL)}`;

describe('safeNext: chỉ đường dẫn trong app (chống open redirect)', () => {
  it('nhận đường dẫn tương đối và URL tuyệt đối cùng origin ({{ .RedirectTo }})', () => {
    expect(safeNext('/s/triet-hoc?tab=muc#c2', ORIGIN)).toBe('/s/triet-hoc?tab=muc#c2');
    expect(safeNext('/', ORIGIN)).toBe('/');
    expect(safeNext('https://sv.test/me', ORIGIN)).toBe('/me');
    expect(safeNext('https://sv.test', ORIGIN)).toBe('/');
  });

  it('từ chối khác origin, scheme lạ, //, \\, ký tự điều khiển, vòng lại /auth/confirm', () => {
    for (const bad of [
      'https://evil.example/',
      'http://sv.test/', // khác scheme = khác origin
      'https://sv.test.evil.example/',
      '//evil.example/x',
      // Cùng origin nhưng chuẩn hoá ra pathname `//evil.example` (protocol-relative).
      '/..//evil.example',
      '/.//evil.example',
      '/a/..//evil.example',
      '/%2e%2e//evil.example',
      'https://sv.test/..//evil.example',
      '/\\evil.example',
      '\\\\evil.example',
      'javascript:alert(1)',
      'data:text/html,hi',
      'evil.example/x',
      '/a\nb',
      '/auth/confirm?token_hash=x&type=recovery',
      'https://sv.test/auth/confirm',
      '',
      '   ',
      `/${'a'.repeat(1001)}`,
      null,
      42,
    ]) {
      expect({ bad, next: safeNext(bad, ORIGIN) }).toEqual({ bad, next: null });
    }
  });
});

describe('parseConfirmParams', () => {
  it('đọc token_hash, type, next (next đã kiểm)', () => {
    expect(
      parseConfirmParams(`?token_hash=${HASH}&type=magiclink${Q_EMAIL}&next=%2Fs%2Fabc`, ORIGIN),
    ).toEqual({ tokenHash: HASH, type: 'magiclink', email: EMAIL, next: '/s/abc' });
    expect(
      parseConfirmParams(
        `?token_hash=pkce_${HASH}&type=recovery${Q_EMAIL}&next=https://evil.example`,
        ORIGIN,
      ),
    ).toEqual({ tokenHash: `pkce_${HASH}`, type: 'recovery', email: EMAIL, next: null });
    // Email có `+` (mẫu thư `| urlquery` → %2B) đọc ra đúng.
    expect(
      parseConfirmParams(`?token_hash=${HASH}&type=invite&email=a%2Bb%40vidu.vn`, ORIGIN)?.email,
    ).toBe('a+b@vidu.vn');
  });

  it('thiếu / sai dạng email → null (không hiện được email đích thì không nhận link)', () => {
    expect(parseConfirmParams(`?token_hash=${HASH}&type=recovery`, ORIGIN)).toBeNull();
    expect(parseConfirmParams(`?token_hash=${HASH}&type=recovery&email=abc`, ORIGIN)).toBeNull();
    expect(parseConfirmParams(`?token_hash=${HASH}&type=recovery&email=`, ORIGIN)).toBeNull();
  });

  it('thiếu / sai dạng token_hash hoặc type lạ → null', () => {
    expect(parseConfirmParams('', ORIGIN)).toBeNull();
    expect(parseConfirmParams('?type=recovery', ORIGIN)).toBeNull();
    expect(parseConfirmParams(`?token_hash=${HASH}`, ORIGIN)).toBeNull();
    expect(parseConfirmParams(`?token_hash=${HASH}&type=sms${Q_EMAIL}`, ORIGIN)).toBeNull();
    expect(
      parseConfirmParams(`?token_hash=a%26b%3Dc%20d&type=recovery${Q_EMAIL}`, ORIGIN),
    ).toBeNull();
    expect(parseConfirmParams(`?token_hash=abc&type=recovery${Q_EMAIL}`, ORIGIN)).toBeNull();
  });
});

describe('confirmFromState (history state sau khi xoá khỏi URL)', () => {
  it('đọc lại và kiểm lại như URL', () => {
    const state = { svConfirm: { tokenHash: HASH, type: 'invite', email: EMAIL, next: null } };
    expect(confirmFromState(state, ORIGIN)).toEqual({
      tokenHash: HASH,
      type: 'invite',
      email: EMAIL,
      next: null,
    });
    expect(
      confirmFromState(
        { svConfirm: { tokenHash: HASH, type: 'signup', email: EMAIL, next: '//evil' } },
        ORIGIN,
      ),
    ).toEqual({ tokenHash: HASH, type: 'signup', email: EMAIL, next: null });
  });

  it('state lạ → null', () => {
    for (const bad of [
      null,
      'x',
      {},
      { svConfirm: { tokenHash: 'x', type: 'recovery', email: EMAIL, next: null } },
      { svConfirm: { tokenHash: HASH, type: 'hack', email: EMAIL, next: null } },
      { svConfirm: { tokenHash: HASH, type: 'recovery', next: null } },
      { svConfirm: { tokenHash: HASH, type: 'recovery', email: 'x', next: null } },
      { svConfirm: { tokenHash: HASH } },
    ]) {
      expect(confirmFromState(bad, ORIGIN)).toBeNull();
    }
  });
});

describe('safeEmail / sameEmail', () => {
  it('safeEmail: nhận chuỗi dạng email, bỏ khoảng trắng hai đầu; từ chối thứ khác', () => {
    expect(safeEmail(' moi@vidu.vn ')).toBe('moi@vidu.vn');
    expect(safeEmail('a+b@vidu.vn')).toBe('a+b@vidu.vn');
    for (const bad of [
      '',
      'abc',
      'a b@c',
      'a@b@c',
      '@b',
      'a@',
      'a@b\u0001c',
      `${'a'.repeat(320)}@b`,
      null,
      1,
    ]) {
      expect({ bad, email: safeEmail(bad) }).toEqual({ bad, email: null });
    }
  });
  it('sameEmail: không phân biệt hoa thường; thiếu một bên là không khớp', () => {
    expect(sameEmail('Moi@Vidu.vn', 'moi@vidu.vn')).toBe(true);
    expect(sameEmail('moi@vidu.vn', 'khac@vidu.vn')).toBe(false);
    expect(sameEmail(null, 'moi@vidu.vn')).toBe(false);
    expect(sameEmail('', '')).toBe(false);
  });
});

describe('confirmDestination', () => {
  const plain = { pendingWelcome: false };
  const invited = { pendingWelcome: true };
  it('recovery: người được mời chưa đặt mật khẩu → /welcome, còn lại → /reset-password', () => {
    expect(confirmDestination('recovery', plain, '/s/x')).toBe('/reset-password');
    expect(confirmDestination('recovery', invited, null)).toBe('/welcome');
  });
  it('invite → /welcome; email_change → /account; magiclink / signup → next hoặc /', () => {
    expect(confirmDestination('invite', plain, '/s/x')).toBe('/welcome');
    expect(confirmDestination('email_change', plain, '/s/x')).toBe('/account');
    expect(confirmDestination('magiclink', plain, '/s/x')).toBe('/s/x');
    expect(confirmDestination('signup', plain, null)).toBe('/');
    expect(confirmDestination('email', plain, '/me')).toBe('/me');
  });
});
