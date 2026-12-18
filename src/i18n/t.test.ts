import { describe, expect, it } from 'vitest';
import { t } from './t';

describe('t', () => {
  it('trả chuỗi theo khoá', () => {
    expect(t('nav.login')).toBe('Đăng nhập');
  });
});
