import { describe, expect, it, vi } from 'vitest';
import { ApiError } from './errors';
import { queryKeys } from './keys';
import {
  nextSearchOffset,
  SEARCH_PAGE_SIZE,
  searchContent,
  searchQueryText,
  searchTextState,
  type SearchHit,
  type SearchResult,
} from './search';
import { createFakeDb, type FakeHandlers } from './testing';

const fake = vi.hoisted(() => ({ client: null as unknown }));
vi.mock('./client', () => ({ db: () => fake.client }));

function setup(handlers: FakeHandlers) {
  const f = createFakeDb(handlers);
  fake.client = f.client;
  return f;
}

function hit(over: Partial<SearchHit> = {}): SearchHit {
  return {
    kind: 'lesson',
    space_id: '11111111-1111-4111-8111-111111111111',
    space_slug: 'triet-hoc',
    space_title: 'Triết học',
    item_id: '22222222-2222-4222-8222-222222222222',
    item_slug: 'bai-1',
    item_title: 'Bài 1',
    item_type: 'lesson',
    question_id: null,
    number: null,
    section_key: null,
    heading: null,
    heading_n: 0,
    excerpt: 'Vật chất là gì',
    rank: 0.5,
    ...over,
  };
}

function page(n: number, total: number): SearchResult {
  return { hits: Array.from({ length: n }, () => hit()), total_estimate: total };
}

describe('searchContent', () => {
  it('gửi chữ thô (chỉ bỏ khoảng trắng hai đầu), loại, không gian, trang; parse kết quả', async () => {
    const f = setup({ rpc: () => ({ data: { hits: [hit()], total_estimate: 1 } }) });
    const r = await searchContent({
      q: '  Triết   HỌC ',
      kinds: ['lesson', 'question'],
      spaceId: 'abc',
      offset: 50,
    });
    expect(f.rpcCalls).toEqual([
      {
        fn: 'search_content',
        args: {
          // Server tự chuẩn hoá bằng search_normalize (cùng phép với index), không dùng
          // normalizeForSearch của client (khác ở dấu kết hợp ngoài tiếng Việt).
          p_q: 'Triết   HỌC',
          p_space_id: 'abc',
          p_types: ['lesson', 'question'],
          p_limit: SEARCH_PAGE_SIZE,
          p_offset: 50,
        },
      },
    ]);
    expect(r.total_estimate).toBe(1);
    expect(r.hits[0]?.item_slug).toBe('bai-1');
  });

  it('kinds null hoặc rỗng → p_types null', async () => {
    const f = setup({ rpc: () => ({ data: { hits: [], total_estimate: 0 } }) });
    await searchContent({ q: 'ab', kinds: null, spaceId: null });
    await searchContent({ q: 'ab', kinds: [], spaceId: null });
    expect(f.rpcCalls.map((c) => c.args.p_types)).toEqual([null, null]);
  });

  it('dữ liệu sai dạng → ApiError invalid_input', async () => {
    setup({ rpc: () => ({ data: { hits: [{ kind: 'bogus' }], total_estimate: 1 } }) });
    await expect(searchContent({ q: 'ab', kinds: null, spaceId: null })).rejects.toMatchObject({
      code: 'invalid_input',
    });
  });

  it('lỗi server giữ mã và detail', async () => {
    setup({
      rpc: () => ({ error: { code: '22023', message: 'invalid_input', details: 'q' } }),
    });
    const err = await searchContent({ q: 'ab', kinds: null, spaceId: null }).catch(
      (e: unknown) => e,
    );
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ code: 'invalid_input', detail: 'q' });
  });
});

describe('searchQueryText', () => {
  it('giữ nguyên dấu (cả dấu Thái / Devanagari), chỉ bỏ khoảng trắng hai đầu', () => {
    expect(searchQueryText('  Triết học ')).toBe('Triết học');
    expect(searchQueryText('\u0e01\u0e34 ')).toBe('\u0e01\u0e34');
    expect(searchQueryText('ka\u0901')).toBe('ka\u0901');
  });
});

describe('searchTextState', () => {
  it('khớp giới hạn của server', () => {
    expect(searchTextState('')).toBe('short');
    expect(searchTextState(' a ')).toBe('short');
    expect(searchTextState('ab')).toBe('ok');
    expect(searchTextState('Đ ')).toBe('short');
    expect(searchTextState('a'.repeat(200))).toBe('ok');
    expect(searchTextState('a'.repeat(201))).toBe('long');
    expect(searchTextState(' '.repeat(1000) + 'ab')).toBe('long');
  });
});

describe('nextSearchOffset', () => {
  it('trang thiếu hoặc đủ tổng thì dừng', () => {
    expect(nextSearchOffset([])).toBeUndefined();
    expect(nextSearchOffset([page(10, 10)])).toBeUndefined();
    expect(nextSearchOffset([page(50, 50)])).toBeUndefined();
    expect(nextSearchOffset([page(50, 120)])).toBe(50);
    expect(nextSearchOffset([page(50, 120), page(50, 120)])).toBe(100);
  });

  it('không vượt offset 500 của server', () => {
    const pages = Array.from({ length: 10 }, () => page(50, 9999));
    expect(nextSearchOffset(pages)).toBe(500);
    expect(nextSearchOffset([...pages, page(50, 9999)])).toBeUndefined();
  });
});

describe('queryKeys.search', () => {
  it('nằm dưới tiền tố searchAll (AuthProvider reset khi đổi danh tính)', () => {
    const key = queryKeys.search('ab', { type: 'all', space: null });
    expect(key.slice(0, 2)).toEqual([...queryKeys.searchAll]);
  });
});
