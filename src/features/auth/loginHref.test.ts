import { describe, expect, it } from 'vitest';
import { loginHref, normalizeInviteCode, withNext } from './loginHref';

describe('loginHref', () => {
  it('gắn trang hiện tại vào ?next=', () => {
    expect(loginHref('/s/hoa-hoc', '?tab=quiz')).toBe('/login?next=%2Fs%2Fhoa-hoc%3Ftab%3Dquiz');
  });

  it('ở trang chủ thì không cần next', () => {
    expect(loginHref('/', '')).toBe('/login');
  });

  it('ở /login hoặc /signup thì giữ next cũ, không lồng next vào next', () => {
    expect(loginHref('/signup', '?next=%2Fs%2Fa&code=X')).toBe('/login?next=%2Fs%2Fa');
    expect(loginHref('/login', '')).toBe('/login');
    expect(loginHref('/Login/', '?next=%2Fs%2Fa')).toBe('/login?next=%2Fs%2Fa');
  });
});

describe('withNext', () => {
  it('bỏ next không an toàn', () => {
    expect(withNext('/signup', '//evil.example')).toBe('/signup');
    expect(withNext('/signup', 'https://evil.example')).toBe('/signup');
    expect(withNext('/signup', '/login')).toBe('/signup');
    expect(withNext('/signup', null)).toBe('/signup');
  });
});

describe('normalizeInviteCode', () => {
  it('chữ hoa, bỏ khoảng trắng và gạch ngang', () => {
    expect(normalizeInviteCode(' abcd-efgh ijkl ')).toBe('ABCDEFGHIJKL');
  });
});
