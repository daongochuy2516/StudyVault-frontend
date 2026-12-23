import { describe, expect, it } from 'vitest';
import { offsetBelowBars } from './useToastOffset';

describe('offsetBelowBars', () => {
  it('không có thanh nào, hoặc thanh ở xa: giữ nguyên chỗ', () => {
    expect(offsetBelowBars(56, 80, [])).toBe(0);
    expect(offsetBelowBars(56, 80, [{ top: 300, bottom: 350 }])).toBe(0);
    expect(offsetBelowBars(56, 80, [{ top: 0, bottom: 56 }])).toBe(0);
  });

  it('thanh dính ngay dưới header: nằm dưới thanh', () => {
    expect(offsetBelowBars(56, 80, [{ top: 56, bottom: 105 }])).toBe(49);
  });

  it('thanh chưa dính nhưng nằm trong vùng toast: vẫn né', () => {
    expect(offsetBelowBars(56, 80, [{ top: 120, bottom: 170 }])).toBe(114);
  });

  it('né thanh này lại chạm thanh sau: né tiếp, không phụ thuộc thứ tự', () => {
    const bars = [
      { top: 130, bottom: 200 },
      { top: 56, bottom: 105 },
    ];
    expect(offsetBelowBars(56, 80, bars)).toBe(144);
  });

  it('thanh đang ẩn (cao 0) không tính', () => {
    expect(offsetBelowBars(0, 80, [{ top: 0, bottom: 0 }])).toBe(0);
  });
});
