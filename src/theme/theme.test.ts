import { beforeEach, describe, expect, it } from 'vitest';
import { readThemePref, resolveTheme, THEME_STORAGE_KEY, writeThemePref } from './theme';

describe('theme', () => {
  beforeEach(() => localStorage.clear());

  it('mặc định theo hệ thống', () => {
    expect(readThemePref()).toBe('system');
  });

  it('lưu và đọc lại lựa chọn', () => {
    writeThemePref('dark');
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');
    expect(readThemePref()).toBe('dark');
    writeThemePref('system');
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBeNull();
  });

  it('bỏ qua giá trị lạ', () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'blue');
    expect(readThemePref()).toBe('system');
  });

  it('giải theme theo hệ thống', () => {
    expect(resolveTheme('system', true)).toBe('dark');
    expect(resolveTheme('system', false)).toBe('light');
    expect(resolveTheme('light', true)).toBe('light');
  });
});
