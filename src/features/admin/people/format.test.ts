import { describe, expect, it } from 'vitest';
import type { AdminUser } from '../../../api/adminUsers';
import {
  expiresAtFrom,
  filterUsers,
  groupCode,
  normalizeTtl,
  parseMaxUses,
  toRole,
} from './format';
import { generatePassword, passwordProblem } from './password';
import { diffSettings } from './settingsDraft';

function user(p: Partial<AdminUser>): AdminUser {
  return {
    id: 'u',
    email: null,
    display_name: 'x',
    role: 'member',
    disabled: false,
    created_at: '2026-01-01T00:00:00Z',
    last_seen_at: null,
    last_sign_in_at: null,
    invite_code: null,
    ...p,
  };
}

describe('generatePassword', () => {
  it('đủ dài, có chữ thường, chữ hoa, số và không có ký tự dễ nhầm', () => {
    for (let i = 0; i < 200; i++) {
      const p = generatePassword();
      expect(p).toHaveLength(16);
      expect(p).toMatch(/[a-z]/);
      expect(p).toMatch(/[A-Z]/);
      expect(p).toMatch(/[2-9]/);
      expect(p).not.toMatch(/[0O1lI]/);
    }
  });

  it('không ngắn hơn 12 và không dài quá 72', () => {
    expect(generatePassword(4)).toHaveLength(12);
    expect(generatePassword(500)).toHaveLength(72);
  });

  it('không lặp lại', () => {
    const set = new Set(Array.from({ length: 50 }, () => generatePassword()));
    expect(set.size).toBe(50);
  });

  it('passwordProblem kiểm 8–72 ký tự', () => {
    expect(passwordProblem('1234567')).toBe('short');
    expect(passwordProblem('12345678')).toBeNull();
    expect(passwordProblem('a'.repeat(73))).toBe('long');
  });
});

describe('format', () => {
  it('groupCode chia nhóm 4 ký tự', () => {
    expect(groupCode('ABCDEFGHIJKL')).toBe('ABCD-EFGH-IJKL');
    expect(groupCode('ABCDE')).toBe('ABCD-E');
    expect(groupCode('')).toBe('');
  });

  it('expiresAtFrom tính từ thời điểm bấm, none = null', () => {
    const now = new Date('2026-12-01T00:00:00Z');
    expect(expiresAtFrom('14', now)).toBe('2026-12-15T00:00:00.000Z');
    expect(expiresAtFrom('1', now)).toBe('2026-12-02T00:00:00.000Z');
    expect(expiresAtFrom('none', now)).toBeNull();
  });

  it('normalizeTtl khớp cách Postgres in interval', () => {
    expect(normalizeTtl('30 days')).toBe('30 days');
    expect(normalizeTtl('1 day')).toBe('1 day');
    expect(normalizeTtl('1 year')).toBe('365 days');
    expect(normalizeTtl('12:00:00')).toBe('12:00:00');
  });

  it('parseMaxUses chỉ nhận số nguyên 1–1000', () => {
    expect(parseMaxUses('1')).toBe(1);
    expect(parseMaxUses(' 1000 ')).toBe(1000);
    expect(parseMaxUses('0')).toBeNull();
    expect(parseMaxUses('1001')).toBeNull();
    expect(parseMaxUses('2.5')).toBeNull();
    expect(parseMaxUses('')).toBeNull();
    expect(parseMaxUses('-3')).toBeNull();
  });

  it('toRole: giá trị lạ coi là member', () => {
    expect(toRole('editor')).toBe('editor');
    expect(toRole('owner')).toBe('member');
  });

  it('filterUsers tìm không dấu theo tên hoặc email, sắp theo tên', () => {
    const list = [
      user({ id: '1', display_name: 'Trần Bình', email: 'binh@x.vn' }),
      user({ id: '2', display_name: 'Nguyễn Đức An', email: 'an@x.vn' }),
      user({ id: '3', display_name: 'Lê Chi', email: null }),
    ];
    expect(filterUsers(list, '').map((u) => u.id)).toEqual(['3', '2', '1']);
    expect(filterUsers(list, 'nguyen duc').map((u) => u.id)).toEqual(['2']);
    expect(filterUsers(list, 'BINH@').map((u) => u.id)).toEqual(['1']);
    expect(filterUsers(list, 'zzz')).toEqual([]);
  });
});

describe('diffSettings', () => {
  const base = { site_name: 'A', tagline: '', default_grant_ttl: '30 days', signup_enabled: true };
  it('chỉ trả trường đã đổi, bỏ qua khoảng trắng thừa', () => {
    expect(diffSettings(base, { ...base, site_name: ' A ' })).toEqual({});
    expect(diffSettings(base, { ...base, signup_enabled: false })).toEqual({
      signup_enabled: false,
    });
    expect(diffSettings(base, { ...base, site_name: 'B ', default_grant_ttl: '7 days' })).toEqual({
      site_name: 'B',
      default_grant_ttl: '7 days',
    });
  });
});
