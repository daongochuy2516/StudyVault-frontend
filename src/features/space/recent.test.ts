import { beforeEach, describe, expect, it } from 'vitest';
import { LEGACY_RECENT_KEY, readRecent, recentKey, recordRecent } from './recent';

const entry = (itemSlug: string) => ({
  spaceSlug: 'triet',
  spaceTitle: 'Triết',
  itemSlug,
  itemTitle: `Mục ${itemSlug}`,
  itemType: 'link',
});

beforeEach(() => localStorage.clear());

describe('recent', () => {
  it('rỗng khi chưa có gì hoặc dữ liệu hỏng', () => {
    expect(readRecent(null)).toEqual([]);
    localStorage.setItem(recentKey(null), '{không phải json');
    expect(readRecent(null)).toEqual([]);
    localStorage.setItem(recentKey(null), JSON.stringify({ a: 1 }));
    expect(readRecent(null)).toEqual([]);
  });

  it('ghi mới nhất lên đầu và bỏ bản trùng', () => {
    recordRecent(null, entry('a'), 1);
    recordRecent(null, entry('b'), 2);
    recordRecent(null, entry('a'), 3);
    expect(readRecent(null).map((e) => [e.itemSlug, e.visitedAt])).toEqual([
      ['a', 3],
      ['b', 2],
    ]);
  });

  it('giữ tối đa 10 dòng', () => {
    for (let i = 0; i < 15; i++) recordRecent(null, entry(`m${i}`), i);
    const list = readRecent(null);
    expect(list).toHaveLength(10);
    expect(list[0]?.itemSlug).toBe('m14');
  });

  it('bỏ từng dòng sai định dạng, giữ dòng đúng', () => {
    localStorage.setItem(
      recentKey(null),
      JSON.stringify([{ ...entry('ok'), visitedAt: 5 }, { itemSlug: 1 }, null]),
    );
    expect(readRecent(null).map((e) => e.itemSlug)).toEqual(['ok']);
  });

  it('tách theo danh tính: tài khoản khác và khách không thấy của nhau', () => {
    recordRecent('user-a', entry('a'), 1);
    recordRecent(null, entry('g'), 2);
    expect(localStorage.getItem(recentKey('user-a'))).not.toBeNull();
    expect(recentKey('user-a')).toBe('sv:recent:v1:user-a');
    expect(recentKey(null)).toBe('sv:recent:v1:guest');
    expect(readRecent('user-a').map((e) => e.itemSlug)).toEqual(['a']);
    expect(readRecent('user-b')).toEqual([]);
    expect(readRecent(null).map((e) => e.itemSlug)).toEqual(['g']);
  });

  it('xoá bản cũ chưa tách danh tính, không hiện cho ai', () => {
    localStorage.setItem(LEGACY_RECENT_KEY, JSON.stringify([{ ...entry('old'), visitedAt: 1 }]));
    expect(readRecent(null)).toEqual([]);
    expect(localStorage.getItem(LEGACY_RECENT_KEY)).toBeNull();
  });
});
