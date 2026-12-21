import { describe, expect, it } from 'vitest';
import { mulberry32, randomSeed, shuffle, toSeed } from './rng';

describe('mulberry32', () => {
  it('cùng seed → cùng dãy, khác seed → khác dãy', () => {
    const a = mulberry32(42);
    const b = mulberry32(42);
    const c = mulberry32(43);
    const sa = [a(), a(), a()];
    expect([b(), b(), b()]).toEqual(sa);
    expect([c(), c(), c()]).not.toEqual(sa);
  });

  it('giá trị trong [0, 1)', () => {
    const r = mulberry32(7);
    for (let i = 0; i < 1000; i++) {
      const x = r();
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
    }
  });
});

describe('shuffle', () => {
  const items = Array.from({ length: 20 }, (_, i) => i);

  it('ổn định theo seed, không sửa mảng vào, là hoán vị', () => {
    const x = shuffle(items, mulberry32(1));
    const y = shuffle(items, mulberry32(1));
    expect(x).toEqual(y);
    expect(x).not.toEqual(items);
    expect([...x].sort((a, b) => a - b)).toEqual(items);
    expect(items[0]).toBe(0);
  });

  it('mảng rỗng / một phần tử', () => {
    expect(shuffle([], mulberry32(1))).toEqual([]);
    expect(shuffle(['a'], mulberry32(1))).toEqual(['a']);
  });
});

describe('seed', () => {
  it('toSeed ép về uint32', () => {
    expect(toSeed(-1)).toBe(4294967295);
    expect(toSeed(1.9)).toBe(1);
    expect(toSeed(Number.NaN)).toBe(0);
  });

  it('randomSeed là uint32', () => {
    const s = randomSeed();
    expect(Number.isInteger(s)).toBe(true);
    expect(s).toBeGreaterThanOrEqual(0);
    expect(s).toBeLessThan(2 ** 32);
  });
});
