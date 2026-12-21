import { describe, expect, it } from 'vitest';
import { formatWait, rateLimitedMessage } from './GradingPanel';

// Câu báo rate_limited (023): khách có một trần duy nhất 10 bài thi / mạng / 24 giờ nên được mời
// đăng nhập; tài khoản giữ câu cũ theo số giây.

describe('rateLimitedMessage', () => {
  it('khách: mời đăng nhập, thời gian chờ làm tròn lên theo giờ / phút', () => {
    expect(rateLimitedMessage(82_800, true, 'start')).toBe(
      'Khách chỉ làm được 10 bài thi mỗi ngày. Đăng nhập để làm tiếp, hoặc thử lại sau khoảng 23 giờ.',
    );
    expect(rateLimitedMessage(90, true, 'submit')).toMatch(/khoảng 2 phút\.$/);
  });

  it('tài khoản: câu cũ theo số giây, lúc bắt đầu khác lúc nộp', () => {
    expect(rateLimitedMessage(30, false, 'start')).toBe(
      'Bạn bắt đầu bài thi quá nhiều lần. Thử lại sau 30 giây.',
    );
    expect(rateLimitedMessage(30, false, 'submit')).toBe(
      'Bạn nộp quá nhiều lần. Thử lại sau 30 giây.',
    );
  });

  it('formatWait: tối thiểu 1 phút, từ 1 giờ trở lên tính theo giờ', () => {
    expect(formatWait(1)).toBe('1 phút');
    expect(formatWait(3599)).toBe('60 phút');
    expect(formatWait(3600)).toBe('1 giờ');
    expect(formatWait(3601)).toBe('2 giờ');
  });
});
