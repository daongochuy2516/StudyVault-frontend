import { describe, expect, it } from 'vitest';
import { fold, highlight, normalizeForSearch, removeDiacritics, slugify } from './text';

describe('removeDiacritics', () => {
  it('bỏ dấu và đ', () => {
    expect(removeDiacritics('Đường lối cách mạng')).toBe('Duong loi cach mang');
  });

  it('xử lý chuỗi NFD (dán từ PDF)', () => {
    expect(removeDiacritics('Tri\u00ea\u0301t ho\u0323c')).toBe('Triet hoc');
  });
});

describe('fold', () => {
  it('bỏ dấu, đ/Đ → d/D, giữ hoa thường', () => {
    expect(fold('Đảng Cộng sản đầu tiên')).toBe('Dang Cong san dau tien');
  });

  it('gộp và cắt khoảng trắng (cả tab, xuống dòng)', () => {
    expect(fold('  Vật\t chất \n  ý thức ')).toBe('Vat chat y thuc');
  });

  it('NFC và NFD cho cùng kết quả', () => {
    const nfc = 'Nguyễn Ái Quốc'.normalize('NFC');
    const nfd = 'Nguyễn Ái Quốc'.normalize('NFD');
    expect(fold(nfc)).toBe(fold(nfd));
    expect(fold(nfd)).toBe('Nguyen Ai Quoc');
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

describe('highlight', () => {
  const join = (segs: { text: string }[]) => segs.map((s) => s.text).join('');
  const matches = (segs: { text: string; match: boolean }[]) =>
    segs.filter((s) => s.match).map((s) => s.text);

  it('khớp không dấu, không phân biệt hoa thường', () => {
    const text = 'Hình thức tồn tại của Vật chất là gì?';
    const segs = highlight(text, 'vat chat');
    expect(matches(segs)).toEqual(['Vật chất']);
    expect(join(segs)).toBe(text);
  });

  it('truy vấn có dấu vẫn khớp chuỗi có dấu khác dạng', () => {
    expect(matches(highlight('Đường lối', 'duong'))).toEqual(['Đường']);
    expect(matches(highlight('Duong loi', 'Đường'))).toEqual(['Duong']);
  });

  it('nhiều lần khớp, không chồng lấn', () => {
    const segs = highlight('Ý thức và ý thức xã hội', 'y thuc');
    expect(segs).toEqual([
      { text: 'Ý thức', match: true },
      { text: ' và ', match: false },
      { text: 'ý thức', match: true },
      { text: ' xã hội', match: false },
    ]);
    expect(matches(highlight('aaaa', 'aa'))).toEqual(['aa', 'aa']);
  });

  it('chuỗi gốc NFD: đoạn khớp gồm cả dấu rời, chỉ số ánh xạ đúng', () => {
    const text = 'Triết học Mác'.normalize('NFD');
    expect(text.length).toBeGreaterThan('Triết học Mác'.length);
    const segs = highlight(text, 'hoc mac');
    expect(join(segs)).toBe(text);
    expect(matches(segs).map((s) => s.normalize('NFC'))).toEqual(['học Mác']);
    // Khớp ở cuối chuỗi: lấy cả dấu rời của ký tự cuối.
    const tail = highlight('Lênin'.normalize('NFD'), 'nin');
    expect(matches(tail)).toEqual(['nin']);
    const accented = highlight('Lê'.normalize('NFD'), 'le');
    expect(matches(accented)[0]?.normalize('NFC')).toBe('Lê');
  });

  it('truy vấn NFD khớp chuỗi NFC', () => {
    expect(matches(highlight('Nhận thức', 'nhận'.normalize('NFD')))).toEqual(['Nhận']);
  });

  it('khoảng trắng nhiều trong chuỗi gốc khớp một dấu cách trong truy vấn', () => {
    const segs = highlight('vật   chất', 'vat chat');
    expect(matches(segs)).toEqual(['vật   chất']);
  });

  it('ký tự ngoài BMP không làm lệch chỉ số', () => {
    const text = '😀 Mác 😀 Lênin';
    expect(matches(highlight(text, 'lenin'))).toEqual(['Lênin']);
    expect(join(highlight(text, 'mac'))).toBe(text);
  });

  it('truy vấn rỗng hoặc không khớp', () => {
    expect(highlight('Vật chất', '   ')).toEqual([{ text: 'Vật chất', match: false }]);
    expect(highlight('Vật chất', 'xyz')).toEqual([{ text: 'Vật chất', match: false }]);
    expect(highlight('', 'a')).toEqual([]);
  });
});
