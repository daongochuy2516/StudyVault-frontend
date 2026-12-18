import { describe, expect, it } from 'vitest';
import { normalizeForSearch, removeDiacritics, slugify } from './text';

describe('removeDiacritics', () => {
  it('bỏ dấu và đ', () => {
    expect(removeDiacritics('Đường lối cách mạng')).toBe('Duong loi cach mang');
  });

  it('xử lý chuỗi NFD (dán từ PDF)', () => {
    expect(removeDiacritics('Tri\u00ea\u0301t ho\u0323c')).toBe('Triet hoc');
  });
});

describe('normalizeForSearch', () => {
  it('chữ thường, gộp khoảng trắng', () => {
    expect(normalizeForSearch('  Chủ   NGHĨA  duy vật ')).toBe('chu nghia duy vat');
  });
});

describe('slugify', () => {
  it('tạo slug từ tiêu đề tiếng Việt', () => {
    expect(slugify('Triết học Mác – Lênin (K1)')).toBe('triet-hoc-mac-lenin-k1');
  });

  it('cắt độ dài mà không để gạch cuối', () => {
    expect(slugify('ab cd ef', 4)).toBe('ab-c');
    expect(slugify('ab cd', 3)).toBe('ab');
  });

  it('chuỗi không có chữ thì rỗng', () => {
    expect(slugify('!!!')).toBe('');
  });
});
