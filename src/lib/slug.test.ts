import { describe, expect, it } from 'vitest';
import { HEADING_ID_PREFIX, headingId } from './slug';

describe('headingId', () => {
  it('luôn có tiền tố cố định (không che biến toàn cục trên window)', () => {
    expect(headingId('turnstile')).toBe('h-turnstile');
    expect(headingId('root')).toBe(`${HEADING_ID_PREFIX}root`);
  });
});
