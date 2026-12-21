import { describe, expect, it } from 'vitest';
import { assetUsageMap, usersLabel } from './assetUsage';
import { previewScrollFor, topLineOf } from './scrollSync';
import { svlfIssueLocation, svlfIssueMessage } from './svlfIssueText';

describe('cuộn đồng bộ', () => {
  it('topLineOf theo tỉ lệ cuộn', () => {
    expect(topLineOf(0, 1000, 100)).toBe(0);
    expect(topLineOf(500, 1000, 100)).toBe(50);
    expect(topLineOf(10, 0, 100)).toBe(0);
  });

  it('nội suy giữa các heading', () => {
    const anchors = [
      { line: 10, top: 400 },
      { line: 20, top: 1400 },
    ];
    // Đúng dòng heading → đúng vị trí heading.
    expect(previewScrollFor(10, 40, anchors, 3000, 5000)).toBe(400);
    // Giữa hai heading → giữa hai vị trí.
    expect(previewScrollFor(15, 40, anchors, 3000, 5000)).toBe(900);
    // Trước heading đầu: nội suy từ đầu trang.
    expect(previewScrollFor(5, 40, anchors, 3000, 5000)).toBe(200);
    // Sau heading cuối: nội suy tới cuối nội dung.
    expect(previewScrollFor(30, 40, anchors, 3000, 5000)).toBe(2200);
  });

  it('không có heading = cuộn theo tỉ lệ; kẹp trong [0, maxScroll]; bỏ mốc lùi', () => {
    expect(previewScrollFor(50, 100, [], 2000, 1500)).toBe(1000);
    expect(previewScrollFor(100, 100, [], 2000, 1500)).toBe(1500);
    const backwards = [
      { line: 5, top: 800 },
      { line: 8, top: 0 },
    ];
    // Mốc lùi (dòng 8 → 0) bị bỏ: dòng 5..20 nội suy 800 → 1000.
    expect(previewScrollFor(5, 20, backwards, 1000, 2000)).toBe(800);
    expect(previewScrollFor(12.5, 20, backwards, 1000, 2000)).toBe(900);
    // Kẹp ở maxScroll.
    expect(previewScrollFor(20, 20, backwards, 1000, 900)).toBe(900);
  });
});

describe('nơi dùng asset', () => {
  const lessons = [
    { item_id: 'a', title: 'Bài A', body_md: '![](asset:so-do.webp) và ![x](asset:hinh.png)' },
    { item_id: 'b', title: 'Bài B', body_md: 'Xem asset:so-do.webp.\n\n`asset:trong-code`' },
    { item_id: 'c', title: 'Bài C', body_md: 'không có ảnh' },
  ];

  it('gom theo tên, bỏ tham chiếu trong code', () => {
    const map = assetUsageMap(lessons);
    expect(map.get('so-do.webp')?.map((u) => u.title)).toEqual(['Bài A', 'Bài B']);
    expect(map.get('hinh.png')?.map((u) => u.item_id)).toEqual(['a']);
    expect(map.has('trong-code')).toBe(false);
  });

  it('usersLabel rút gọn danh sách', () => {
    const users = ['1', '2', '3', '4', '5'].map((n) => ({ item_id: n, title: `Bài ${n}` }));
    expect(usersLabel(users)).toEqual({ shown: ['Bài 1', 'Bài 2', 'Bài 3'], more: 2 });
    expect(usersLabel(users.slice(0, 2))).toEqual({ shown: ['Bài 1', 'Bài 2'], more: 0 });
  });
});

describe('chữ của lỗi SVLF', () => {
  it('vị trí: dòng + trường front matter', () => {
    expect(svlfIssueLocation({ path: 'frontMatter.tags[2]', line: 5 })).toBe('Dòng 5 · Thẻ 3');
    expect(svlfIssueLocation({ path: 'body', line: null })).toBe('');
  });

  it('thông điệp có tham số', () => {
    expect(
      svlfIssueMessage({ code: 'W_MISSING_ASSET', path: 'body', params: { name: 'a.png' } }),
    ).toContain('a.png');
    expect(svlfIssueMessage({ code: 'E_REQUIRED', path: 'frontMatter.title' })).toBe(
      'Thiếu Tiêu đề.',
    );
    expect(svlfIssueMessage({ code: 'E_LIMIT', path: 'body', params: { max: 500000 } })).toContain(
      '500000',
    );
  });
});
