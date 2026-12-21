import { describe, expect, it } from 'vitest';
import type { SearchHit } from '../../api/search';
import { listHeadings } from '../../formats/svlf';
import { highlightTerms } from './highlightTerms';
import { bankQuery, headingSlug, hitHref } from './links';
import {
  groupHits,
  kindsForType,
  parseSearchType,
  parseSpaceParam,
  queryTerms,
} from './searchParams';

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
    excerpt: '',
    rank: 0.5,
    ...over,
  };
}

describe('URL của trang tìm kiếm', () => {
  it('type lạ về all; other = pdf + html + link', () => {
    expect(parseSearchType(null)).toBe('all');
    expect(parseSearchType('bogus')).toBe('all');
    expect(parseSearchType('question')).toBe('question');
    expect(kindsForType('all')).toBeNull();
    expect(kindsForType('lesson')).toEqual(['lesson']);
    expect(kindsForType('other')).toEqual(['pdf', 'html', 'link']);
  });

  it('space chỉ nhận uuid', () => {
    expect(parseSpaceParam(null)).toBeNull();
    expect(parseSpaceParam('triet-hoc')).toBeNull();
    expect(parseSpaceParam(' 11111111-1111-4111-8111-11111111111A ')).toBe(
      '11111111-1111-4111-8111-11111111111a',
    );
  });
});

describe('groupHits', () => {
  it('theo thứ tự nhóm cố định, giữ thứ tự rank trong nhóm, bỏ nhóm rỗng', () => {
    const hits = [
      hit({ kind: 'question', question_id: 'q1' }),
      hit({ kind: 'link', item_slug: 'l' }),
      hit({ kind: 'space' }),
      hit({ kind: 'question', question_id: 'q2' }),
      hit({ kind: 'pdf', item_slug: 'p' }),
    ];
    const groups = groupHits(hits);
    expect(groups.map((g) => g.group)).toEqual(['space', 'question', 'other']);
    expect(groups[1]?.hits.map((h) => h.question_id)).toEqual(['q1', 'q2']);
    expect(groups[2]?.hits.map((h) => h.item_slug)).toEqual(['l', 'p']);
  });
});

describe('queryTerms', () => {
  it('bỏ dấu, bỏ từ loại trừ và "or", tách dấu câu, từ dài trước', () => {
    expect(queryTerms('Triết  học -Mác or "vật chất"')).toEqual(['triet', 'chat', 'hoc', 'vat']);
    expect(queryTerms('')).toEqual([]);
  });
});

describe('highlightTerms', () => {
  it('tô nhiều từ không dấu, nối lại đúng chuỗi gốc', () => {
    const text = 'Vật chất và ý thức';
    const segs = highlightTerms(text, ['chat', 'thuc']);
    expect(segs.map((s) => s.text).join('')).toBe(text);
    expect(segs.filter((s) => s.match).map((s) => s.text)).toEqual(['chất', 'thức']);
    expect(highlightTerms('', ['a'])).toEqual([]);
    expect(highlightTerms('abc', [])).toEqual([{ text: 'abc', match: false }]);
  });
});

describe('headingSlug', () => {
  it('khớp slug của trình đọc bài học, kể cả heading trùng chữ', () => {
    const body = '# Mở đầu\n\n## Lặp\n\nx\n\n## Lặp\n\ny\n\n## **Mục** `tiêu`\n';
    const slugs = listHeadings(body).map((h) => h.slug);
    expect(headingSlug('Mở đầu')).toBe(slugs[0]);
    expect(headingSlug('Lặp', 0)).toBe(slugs[1]);
    expect(headingSlug('Lặp', 1)).toBe(slugs[2]);
    expect(headingSlug('**Mục** `tiêu`')).toBe(slugs[3]);
  });
});

describe('hitHref', () => {
  it('không gian, mục, bài học có neo heading', () => {
    expect(hitHref(hit({ kind: 'space', item_slug: null }), 'x')).toBe('/s/triet-hoc');
    expect(hitHref(hit({ kind: 'pdf', item_slug: 'de-thi' }), 'x')).toBe('/s/triet-hoc/de-thi');
    expect(hitHref(hit(), 'x')).toBe('/s/triet-hoc/bai-1');
    expect(hitHref(hit({ heading: 'Mục tiêu', heading_n: 0 }), 'x')).toBe(
      '/s/triet-hoc/bai-1#h-muc-tieu',
    );
    expect(hitHref(hit({ heading: 'Lặp', heading_n: 1 }), 'x')).toBe('/s/triet-hoc/bai-1#h-lap-1');
  });

  it('câu hỏi mở Kho đáp án: cụm tìm nếu đề chứa nguyên cụm, không thì số câu', () => {
    const q = hit({
      kind: 'question',
      item_slug: 'trac-nghiem',
      item_type: 'quiz',
      question_id: 'q',
      number: 12,
      excerpt: 'Hình thức tồn tại của vật chất là gì?',
    });
    expect(hitHref(q, 'Vat chat')).toBe('/s/triet-hoc/trac-nghiem?view=bank&q=Vat+chat');
    expect(bankQuery(q, 'chat vat')).toBe('12');
    expect(bankQuery(q, '"vat chat"')).toBe('12');
    expect(bankQuery(q, 'vat -chat')).toBe('12');
    expect(bankQuery({ ...q, number: null }, 'abc')).toBe('abc');
  });
});
