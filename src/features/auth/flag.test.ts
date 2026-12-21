import { afterEach, describe, expect, it, vi } from 'vitest';
import { isEmailAuthEnabled } from './flag';

describe('isEmailAuthEnabled (VITE_EMAIL_AUTH_ENABLED, D-48)', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('mặc định tắt (biến trống / không đặt)', () => {
    vi.stubEnv('VITE_EMAIL_AUTH_ENABLED', '');
    expect(isEmailAuthEnabled()).toBe(false);
  });

  it.each(['true', 'TRUE', ' 1 ', 'yes', 'on'])('bật với %j', (value) => {
    vi.stubEnv('VITE_EMAIL_AUTH_ENABLED', value);
    expect(isEmailAuthEnabled()).toBe(true);
  });

  it.each(['false', '0', 'off', 'tat'])('tắt với %j', (value) => {
    vi.stubEnv('VITE_EMAIL_AUTH_ENABLED', value);
    expect(isEmailAuthEnabled()).toBe(false);
  });
});
