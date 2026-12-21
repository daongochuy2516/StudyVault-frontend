import { beforeEach, describe, expect, it } from 'vitest';
import {
  clearLocalPosition,
  MAX_POSITIONS,
  normalizePosition,
  positionKey,
  readingRatio,
  readLocalPosition,
  worthResuming,
  writeLocalPosition,
} from './position';
import { DEFAULT_PREFS, readPrefs, READER_PREFS_KEY, stepValue, writePrefs } from './prefs';

beforeEach(() => localStorage.clear());

describe('vị trí đọc trên máy', () => {
  it('ghi / đọc theo bài và theo danh tính (khách tách khỏi tài khoản)', () => {
    writeLocalPosition(null, 'bai-1', { heading: 'cau-3', ratio: 0.42 });
    writeLocalPosition('u1', 'bai-1', { ratio: 0.9 });
    expect(readLocalPosition(null, 'bai-1')).toEqual({ heading: 'cau-3', ratio: 0.42 });
    expect(readLocalPosition('u1', 'bai-1')).toEqual({ ratio: 0.9 });
    expect(readLocalPosition('u2', 'bai-1')).toBeNull();
    expect(localStorage.getItem(positionKey(null))).toContain('cau-3');
    clearLocalPosition(null, 'bai-1');
    expect(readLocalPosition(null, 'bai-1')).toBeNull();
  });

  it(`giữ tối đa ${MAX_POSITIONS} bài gần nhất`, () => {
    for (let i = 0; i <= MAX_POSITIONS; i++) writeLocalPosition(null, `b${i}`, { ratio: 0.5 }, i);
    expect(readLocalPosition(null, 'b0')).toBeNull();
    expect(readLocalPosition(null, `b${MAX_POSITIONS}`)).toEqual({ ratio: 0.5 });
  });

  it('dữ liệu hỏng / sai dạng → coi như chưa có', () => {
    localStorage.setItem(positionKey(null), '{oops');
    expect(readLocalPosition(null, 'x')).toBeNull();
    localStorage.setItem(positionKey(null), JSON.stringify({ x: { ratio: 7, at: 1 } }));
    expect(readLocalPosition(null, 'x')).toBeNull();
  });

  it('chuẩn hoá: tỉ lệ kẹp 0–1, làm tròn 3 chữ số', () => {
    expect(normalizePosition({ ratio: 1.4 })).toEqual({ ratio: 1 });
    expect(normalizePosition({ ratio: 0.123456, heading: 'a' })).toEqual({
      ratio: 0.123,
      heading: 'a',
    });
    expect(normalizePosition({ ratio: Number.NaN })).toEqual({});
  });
});

describe('readingRatio', () => {
  it('0 ở đầu bài, 1 khi cuối bài chạm đáy khung nhìn; bài ngắn = 1', () => {
    expect(readingRatio(0, 3000, 1000)).toBe(0);
    expect(readingRatio(-1000, 3000, 1000)).toBe(0.5);
    expect(readingRatio(-2500, 3000, 1000)).toBe(1);
    expect(readingRatio(200, 3000, 1000)).toBe(0);
    expect(readingRatio(0, 800, 1000)).toBe(1);
  });
});

describe('worthResuming', () => {
  it('chỉ hỏi khi đã đọc một đoạn và chưa tới cuối', () => {
    expect(worthResuming(null)).toBe(false);
    expect(worthResuming({ ratio: 0.01, heading: 'mo-dau' })).toBe(false);
    expect(worthResuming({ ratio: 0.3, heading: 'cau-3' })).toBe(true);
    expect(worthResuming({ ratio: 0.99 })).toBe(false);
    expect(worthResuming({ heading: 'cau-3' })).toBe(true);
  });
});

describe('tuỳ chỉnh đọc', () => {
  it('mặc định khi chưa lưu / dữ liệu sai; giá trị lạ thay bằng mặc định từng trường', () => {
    expect(readPrefs()).toEqual(DEFAULT_PREFS);
    localStorage.setItem(READER_PREFS_KEY, JSON.stringify({ fontSize: 'huge', lineWidth: 'wide' }));
    expect(readPrefs()).toEqual({
      fontSize: 'md',
      lineWidth: 'wide',
      spread: false,
      speechRate: 1,
    });
    writePrefs({ fontSize: 'xl', lineWidth: 'narrow', spread: true, speechRate: 1.5 });
    expect(readPrefs()).toEqual({
      fontSize: 'xl',
      lineWidth: 'narrow',
      spread: true,
      speechRate: 1.5,
    });
  });

  it('spread / speechRate sai kiểu hoặc ngoài danh sách thì về mặc định', () => {
    localStorage.setItem(
      READER_PREFS_KEY,
      JSON.stringify({ fontSize: 'lg', lineWidth: 'normal', spread: 'yes', speechRate: 9 }),
    );
    expect(readPrefs()).toEqual({
      fontSize: 'lg',
      lineWidth: 'normal',
      spread: false,
      speechRate: 1,
    });
  });

  it('stepValue dừng ở hai đầu', () => {
    const list = ['a', 'b', 'c'] as const;
    expect(stepValue(list, 'b', 1)).toBe('c');
    expect(stepValue(list, 'c', 1)).toBe('c');
    expect(stepValue(list, 'a', -1)).toBe('a');
  });
});
