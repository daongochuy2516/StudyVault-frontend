import { describe, expect, it } from 'vitest';
import { safeNext } from './safeNext';

describe('safeNext: nhận đường dẫn trong app', () => {
  it.each([
    '/',
    '/s/triet-hoc',
    '/s/triet-hoc/chuong-1?view=play',
    '/s/a#cau-3',
    '/admin/spaces/123',
    '/s/tri%E1%BA%BFt', // dấu tiếng Việt đã mã hoá
    '/loginx', // chỉ trùng tiền tố, không phải /login
    '/s/login',
    '/search?q=a%20b',
  ])('%s', (path) => {
    expect(safeNext(path)).toBe(path);
  });
});

describe('safeNext: từ chối', () => {
  it.each([
    ['null', null],
    ['undefined', undefined],
    ['rỗng', ''],
    ['không có / đầu', 's/abc'],
    ['URL tuyệt đối', 'https://evil.example/'],
    ['http', 'http://evil.example'],
    ['protocol-relative', '//evil.example'],
    ['ba gạch', '///evil.example'],
    ['gạch ngược', '/\\evil.example'],
    ['gạch ngược ở giữa', '/s/..\\..\\evil'],
    ['chỉ gạch ngược', '\\\\evil.example'],
    ['javascript:', 'javascript:alert(1)'],
    ['javascript: viết hoa', 'JavaScript:alert(1)'],
    ['data:', 'data:text/html,<script>alert(1)</script>'],
    ['khoảng trắng đầu', ' /s/abc'],
    ['tab giữa hai gạch', '/\t/evil.example'],
    ['xuống dòng', '/\n/evil.example'],
    ['ký tự NUL', '/s/\u0000'],
    ['%2f%2f', '/%2f%2fevil.example'],
    ['%2F%2F viết hoa', '%2F%2Fevil.example'],
    ['%5c', '/%5cevil.example'],
    ['%5C viết hoa', '/%5Cevil.example'],
    ['mã hoá kép', '/%252f%252fevil.example'],
    ['mã hoá kép gạch ngược', '/%255cevil.example'],
    ['tab đã mã hoá', '/%09/evil.example'],
    ['mã hoá hỏng', '/%E0%A4%A'],
    ['/login', '/login'],
    ['/login?next', '/login?next=/s/a'],
    ['/login/', '/login/'],
    ['/LOGIN', '/LOGIN'],
    ['/signup', '/signup?code=abc'],
    ['/./login', '/./login'],
    ['/s/../login', '/s/../login'],
    ['/%6cogin mã hoá', '/%6cogin'],
    ['/reset-password', '/reset-password'],
    ['/forgot-password', '/forgot-password'],
    ['/welcome', '/welcome'],
    ['%2e%2e tới /login', '/s/%2e%2e/login'],
  ])('%s', (_name, raw) => {
    expect(safeNext(raw)).toBe('/');
  });

  it('dùng fallback truyền vào', () => {
    expect(safeNext('https://evil.example', '/me')).toBe('/me');
    expect(safeNext(null, '/admin')).toBe('/admin');
  });
});
