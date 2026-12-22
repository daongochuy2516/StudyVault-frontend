import { describe, expect, it } from 'vitest';
import { t } from '../i18n/t';
import { PALETTE, accentClasses, accentLabelKey, isAccent, toAccent } from './colors';

describe('accentClasses', () => {
  it.each(PALETTE)('%s có đủ class, viết nguyên chuỗi theo tên màu', (accent) => {
    const c = accentClasses(accent);
    expect(c.solid).toBe(`bg-${accent}-500`);
    expect(c.soft).toBe(`bg-${accent}-500/15`);
    expect(c.text).toMatch(new RegExp(`^text-${accent}-(500|600)$`));
    expect(c.ring).toBe(`ring-${accent}-500`);
    // Bìa không ảnh dùng soft + text: không có nền chuyển hai sắc (unslop, 2026-12).
    expect(Object.values(c).join(' ')).not.toMatch(/gradient|bg-linear|from-|to-/);
  });

  it('không có dark: trong class', () => {
    for (const accent of PALETTE) {
      expect(Object.values(accentClasses(accent)).join(' ')).not.toContain('dark:');
    }
  });

  it('null, undefined, giá trị lạ rơi về indigo', () => {
    expect(accentClasses(null)).toEqual(accentClasses('indigo'));
    expect(accentClasses(undefined)).toEqual(accentClasses('indigo'));
    expect(accentClasses('pink' as never)).toEqual(accentClasses('indigo'));
  });
});

describe('accentLabelKey', () => {
  it.each(PALETTE)('%s có nhãn tiếng Việt', (accent) => {
    expect(accentLabelKey(accent)).toBe(`color.${accent}`);
    expect(t(accentLabelKey(accent))).not.toBe('');
  });

  it('mặc định indigo', () => {
    expect(accentLabelKey(null)).toBe('color.indigo');
  });
});

describe('isAccent / toAccent', () => {
  it('nhận đúng tên trong bảng màu', () => {
    expect(isAccent('teal')).toBe(true);
    expect(isAccent('Teal')).toBe(false);
    expect(isAccent(3)).toBe(false);
    expect(toAccent('rose')).toBe('rose');
    expect(toAccent('')).toBe('indigo');
  });
});
