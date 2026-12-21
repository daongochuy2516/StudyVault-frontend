import { describe, expect, it } from 'vitest';
import { emailLinksEnabled } from './supabase';

// Token trên URL (#access_token=…) chỉ được đọc khi bật cờ email (chống login CSRF).
describe('emailLinksEnabled', () => {
  it('chỉ bật với giá trị bật rõ ràng', () => {
    for (const v of ['true', '1', 'yes', 'on', ' TRUE ']) expect(emailLinksEnabled(v)).toBe(true);
    for (const v of [undefined, '', 'false', '0', 'off', 'no', 1, true])
      expect(emailLinksEnabled(v)).toBe(false);
  });
});
