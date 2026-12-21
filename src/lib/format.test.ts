import { describe, expect, it } from 'vitest';
import { setLocale } from '../i18n/locale';
import { formatBytes, formatCount, formatDate, formatRelative, formatTime } from './format';

describe('formatDate', () => {
  it('ngày/tháng/năm theo giờ máy', () => {
    // Giữa ngày theo giờ địa phương để không lệch ngày dù máy chạy test ở múi giờ nào.
    expect(formatDate('2026-12-21T12:00:00')).toBe('21/12/2026');
    expect(formatDate('2026-01-05')).toBe('05/01/2026');
  });

  it('chuỗi hỏng trả rỗng', () => {
    expect(formatDate('không phải ngày')).toBe('');
    expect(formatDate('')).toBe('');
    expect(formatDate('2026-02-30x')).toBe('');
  });
});

describe('formatRelative', () => {
  const now = new Date('2026-12-21T12:00:00Z');

  it('quá khứ có hậu tố "trước"', () => {
    expect(formatRelative('2026-12-21T11:55:00Z', now)).toBe('5 phút trước');
    expect(formatRelative('2026-12-21T09:00:00Z', now)).toBe('3 giờ trước');
    expect(formatRelative('2026-12-18T12:00:00Z', now)).toBe('3 ngày trước');
  });

  it('tương lai có "nữa"', () => {
    expect(formatRelative('2026-12-24T12:00:00Z', now)).toBe('sau 3 ngày nữa');
  });

  it('chuỗi hỏng trả rỗng', () => {
    expect(formatRelative('abc', now)).toBe('');
  });
});

describe('formatTime', () => {
  it('giờ:phút 24 giờ', () => {
    expect(formatTime(new Date('2026-01-05T08:05:00'))).toBe('08:05');
    expect(formatTime(new Date('2026-01-05T20:30:00'))).toBe('20:30');
  });
});

describe('formatBytes', () => {
  it.each([
    [0, '0 B'],
    [-5, '0 B'],
    [Number.NaN, '0 B'],
    [512, '512 B'],
    [1023, '1.023 B'],
    [1024, '1 KB'],
    [1536, '1,5 KB'],
    [1258291, '1,2 MB'],
    [50 * 1024 * 1024, '50 MB'],
    [1.75 * 1024 ** 3, '1,8 GB'],
    [3 * 1024 ** 5, '3.072 TB'],
  ])('%d → %s', (n, expected) => {
    expect(formatBytes(n)).toBe(expected);
  });
});

describe('formatCount', () => {
  it('nhóm hàng nghìn kiểu Việt', () => {
    expect(formatCount(0)).toBe('0');
    expect(formatCount(999)).toBe('999');
    expect(formatCount(1234)).toBe('1.234');
    expect(formatCount(1234567)).toBe('1.234.567');
  });
});

describe('theo ngôn ngữ đang hiển thị (W15)', () => {
  it('tiếng Anh: số, dung lượng, thời gian tương đối kiểu Anh; ngày vẫn ngày/tháng/năm', async () => {
    await setLocale('en');
    try {
      expect(formatCount(1234567)).toBe('1,234,567');
      expect(formatBytes(1258291)).toBe('1.2 MB');
      expect(formatDate('2026-12-21T12:00:00')).toBe('21/12/2026');
      expect(formatTime(new Date('2026-01-05T20:30:00'))).toBe('20:30');
      const now = new Date('2026-12-21T12:00:00Z');
      expect(formatRelative('2026-12-21T11:55:00Z', now)).toBe('5 minutes ago');
      expect(formatRelative('2026-12-24T12:00:00Z', now)).toBe('in 3 days');
    } finally {
      await setLocale('vi');
    }
    expect(formatCount(1234567)).toBe('1.234.567');
  });
});
