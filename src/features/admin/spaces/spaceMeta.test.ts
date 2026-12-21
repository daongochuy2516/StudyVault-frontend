import { describe, expect, it } from 'vitest';
import {
  existingGroupLabels,
  filterSpaces,
  isValidHttpUrl,
  moveId,
  normalizeHttpUrl,
  parseSpaceFilters,
  validateItemSlug,
  validateSpaceSlug,
} from './spaceMeta';

describe('validateSpaceSlug', () => {
  it('chấp nhận slug hợp lệ', () => {
    expect(validateSpaceSlug('toan-12')).toBeNull();
    expect(validateSpaceSlug('abc')).toBeNull();
  });
  it('bắt lỗi rỗng, sai mẫu, ngắn, dài', () => {
    expect(validateSpaceSlug('')).toBe('required');
    expect(validateSpaceSlug('Toan')).toBe('pattern');
    expect(validateSpaceSlug('a--b')).toBe('pattern');
    expect(validateSpaceSlug('-ab')).toBe('pattern');
    expect(validateSpaceSlug('ab-')).toBe('pattern');
    expect(validateSpaceSlug('ab')).toBe('tooShort');
    expect(validateSpaceSlug('a'.repeat(61))).toBe('tooLong');
  });
  it('slug mục cho phép 1 ký tự', () => {
    expect(validateItemSlug('a')).toBeNull();
    expect(validateItemSlug('a'.repeat(81))).toBe('tooLong');
  });
});

describe('isValidHttpUrl', () => {
  it('chỉ nhận http(s) tuyệt đối', () => {
    expect(isValidHttpUrl('https://example.com/a?b=1')).toBe(true);
    expect(isValidHttpUrl('http://x.y')).toBe(true);
    expect(isValidHttpUrl('javascript:alert(1)')).toBe(false);
    expect(isValidHttpUrl('ftp://x.y')).toBe(false);
    expect(isValidHttpUrl('example.com')).toBe(false);
    expect(isValidHttpUrl('https://')).toBe(false);
  });
});

describe('normalizeHttpUrl', () => {
  it('viết thường scheme để khớp check phân biệt hoa thường của DB, giữ nguyên phần còn lại', () => {
    expect(normalizeHttpUrl('  HTTPS://Example.com/A?B=1 ')).toBe('https://Example.com/A?B=1');
    expect(normalizeHttpUrl('Http://x.y')).toBe('http://x.y');
    expect(normalizeHttpUrl('https://x.y')).toBe('https://x.y');
    expect(normalizeHttpUrl('ftp://x.y')).toBe('ftp://x.y');
    expect(/^https?:\/\//.test(normalizeHttpUrl('HTTPS://x.y'))).toBe(true);
  });
});

describe('filterSpaces', () => {
  const spaces = [
    {
      title: 'Triết học Mác – Lênin',
      slug: 'triet-k1',
      visibility: 'password',
      status: 'published',
    },
    { title: 'Toán 12', slug: 'toan-12', visibility: 'public', status: 'draft' },
    { title: 'Lịch sử Đảng', slug: 'lsd', visibility: 'private', status: 'published' },
  ];

  it('tìm không dấu theo tiêu đề hoặc slug', () => {
    const f = parseSpaceFilters(new URLSearchParams('q=triet hoc'));
    expect(filterSpaces(spaces, f).map((s) => s.slug)).toEqual(['triet-k1']);
    expect(
      filterSpaces(spaces, parseSpaceFilters(new URLSearchParams('q=DANG'))).map((s) => s.slug),
    ).toEqual(['lsd']);
    expect(
      filterSpaces(spaces, parseSpaceFilters(new URLSearchParams('q=toan-1'))).map((s) => s.slug),
    ).toEqual(['toan-12']);
  });

  it('lọc theo mức và trạng thái; giá trị lạ trên URL bị bỏ qua', () => {
    const f = parseSpaceFilters(new URLSearchParams('visibility=private&status=published'));
    expect(filterSpaces(spaces, f).map((s) => s.slug)).toEqual(['lsd']);
    const bad = parseSpaceFilters(new URLSearchParams('visibility=xyz&status=nope'));
    expect(bad).toEqual({ visibility: null, status: null, q: '' });
    expect(filterSpaces(spaces, bad)).toHaveLength(3);
  });
});

describe('moveId', () => {
  it('chuyển phần tử và giữ nguyên khi ngoài khoảng', () => {
    expect(moveId(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'c', 'a']);
    expect(moveId(['a', 'b', 'c'], 2, 0)).toEqual(['c', 'a', 'b']);
    expect(moveId(['a', 'b'], 0, 5)).toEqual(['a', 'b']);
    expect(moveId(['a', 'b'], -1, 0)).toEqual(['a', 'b']);
  });
});

describe('existingGroupLabels', () => {
  it('không trùng, bỏ rỗng, giữ thứ tự', () => {
    expect(
      existingGroupLabels([
        { group_label: 'Chương 1' },
        { group_label: null },
        { group_label: ' Chương 2 ' },
        { group_label: 'Chương 1' },
        { group_label: '  ' },
      ]),
    ).toEqual(['Chương 1', 'Chương 2']);
  });
});
