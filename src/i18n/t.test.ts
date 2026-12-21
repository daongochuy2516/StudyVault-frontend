import { describe, expect, it } from 'vitest';
import { t } from './t';
import { viParts } from './vi';

describe('t', () => {
  it('trả chuỗi theo khoá', () => {
    expect(t('nav.login')).toBe('Đăng nhập');
  });

  it('thay tham số', () => {
    expect(t('app.name', { x: 1 })).toBe('StudyVault');
  });

  it('không có khoá trùng giữa các file từ điển', () => {
    const seen = new Map<string, string>();
    const dupes: string[] = [];
    for (const [part, dict] of Object.entries(viParts)) {
      for (const key of Object.keys(dict)) {
        if (seen.has(key)) dupes.push(`${key} (${seen.get(key)} & ${part})`);
        seen.set(key, part);
      }
    }
    expect(dupes).toEqual([]);
  });
});
