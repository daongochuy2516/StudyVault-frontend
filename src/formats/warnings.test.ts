import { describe, expect, it } from 'vitest';
import type { ImportPayload, ImportQuestion } from '../features/quiz/types';
import { parseSvqf } from './svqf';
import {
  assetRefs,
  collectWarnings,
  fixDuplicateNumbers,
  fixLockSuggestions,
  fixOptionPrefixes,
  hasOptionPrefixes,
  stripOptionPrefixes,
  suggestsLock,
} from './warnings';

const opts = (...md: string[]) => md.map((m, i) => ({ id: 'abcdefghij'[i] ?? String(i), md: m }));

const question = (over: Partial<ImportQuestion> = {}): ImportQuestion => ({
  number: null,
  type: 'single',
  stem_md: 'Đề',
  options: opts('Một', 'Hai', 'Ba', 'Bốn'),
  answer: 'a',
  explanation_md: null,
  lock_options: false,
  tags: [],
  difficulty: null,
  source_ref: null,
  flags: [],
  ...over,
});

const payload = (...sections: ImportQuestion[][]): ImportPayload => ({
  title: null,
  language: 'vi',
  sections: sections.map((questions, i) => ({
    key: `p${i + 1}`,
    title: `Phần ${i + 1}`,
    description: null,
    questions,
  })),
});

const list = (p: ImportPayload, options = {}) =>
  collectWarnings(p, options).map((w) => [w.code, w.path]);

describe('W_DUP_STEM', () => {
  it('trùng trong payload, so không dấu / hoa thường / khoảng trắng', () => {
    const w = collectWarnings(
      payload(
        [question({ stem_md: 'Vật chất là gì?' })],
        [question({ stem_md: '  vat   CHAT là gì? ' })],
      ),
    );
    expect(w).toEqual([
      {
        code: 'W_DUP_STEM',
        path: 'sections[1].questions[0].stem',
        batch: null,
        params: { section: 1, question: 1 },
      },
    ]);
  });

  it('trùng với câu đã có trong quiz', () => {
    const w = collectWarnings(payload([question({ stem_md: 'Ý thức là gì?' })]), {
      existingStems: ['Y THUC la gi?'],
    });
    expect(w).toMatchObject([
      { code: 'W_DUP_STEM', path: 'sections[0].questions[0].stem', params: { existing: true } },
    ]);
  });

  it('parseSvqf gắn cờ duplicate cho câu trùng', () => {
    const svqf = {
      format: 'studyvault.quiz',
      version: 1,
      sections: [
        {
          title: 'P',
          questions: [
            { stem: 'Giống', options: ['x', 'y'], answer: 'A' },
            { stem: 'giống', options: ['x', 'y'], answer: 'B' },
          ],
        },
      ],
    };
    const r = parseSvqf(svqf);
    expect(r.data?.sections[0]?.questions.map((x) => x.flags)).toEqual([[], ['duplicate']]);
  });
});

describe('W_DUP_OPTION', () => {
  it('hai phương án giống nhau trong một câu', () => {
    expect(list(payload([question({ options: opts('Vật chất', 'Ý thức', 'vat chat') })]))).toEqual([
      ['W_DUP_OPTION', 'sections[0].questions[0].options[2]'],
    ]);
  });
});

describe('W_NUMBER_GAP', () => {
  it('nhảy cóc hoặc trùng trong một phần; phần khác đếm lại', () => {
    const w = collectWarnings(
      payload(
        [
          question({ number: 1, stem_md: 'a' }),
          question({ number: 2, stem_md: 'b' }),
          question({ number: 4, stem_md: 'c' }),
          question({ number: 4, stem_md: 'd' }),
          question({ number: null, stem_md: 'e' }),
          question({ number: 5, stem_md: 'f' }),
        ],
        [question({ number: 1, stem_md: 'g' })],
      ),
    );
    expect(w.map((x) => [x.code, x.path, x.params])).toEqual([
      ['W_NUMBER_GAP', 'sections[0].questions[2].n', { reason: 'gap', n: 4, expected: 3 }],
      ['W_NUMBER_GAP', 'sections[0].questions[3].n', { reason: 'duplicate', n: 4 }],
    ]);
  });
});

describe('fixDuplicateNumbers', () => {
  it('bỏ số câu trùng trong phần (import_quiz từ chối), giữ câu đầu, không đổi bản gốc', () => {
    const p = payload(
      [question({ number: 4, stem_md: 'c' }), question({ number: 4, stem_md: 'd' })],
      [question({ number: 4, stem_md: 'e' })],
    );
    const fixed = fixDuplicateNumbers(p);
    expect(fixed.sections.map((s) => s.questions.map((x) => x.number))).toEqual([[4, null], [4]]);
    expect(p.sections[0]?.questions[1]?.number).toBe(4);
    expect(list(fixed)).toEqual([]);
  });
});

describe('W_PREFIX', () => {
  it('phát hiện "A.", "B)", "c/", "(D)" đúng chữ cái vị trí', () => {
    const q = question({ options: opts('A. Một', 'B) Hai', 'c/ Ba', '(D) Bốn') });
    expect(list(payload([q]))).toEqual([['W_PREFIX', 'sections[0].questions[0].options']]);
    expect(stripOptionPrefixes(q.options).map((o) => o.md)).toEqual(['Một', 'Hai', 'Ba', 'Bốn']);
  });

  it('không bắt "C. Mác" ở vị trí A hay một phương án lẻ', () => {
    expect(hasOptionPrefixes(opts('C. Mác', 'Ph. Ăngghen', 'V.I. Lênin', 'Hêghen'))).toBe(false);
    expect(hasOptionPrefixes(opts('A. Một', 'Hai', 'Ba', 'Bốn'))).toBe(false);
    expect(hasOptionPrefixes(opts('A: x', 'B: y', 'z', 'w'))).toBe(true);
  });

  it('sửa tự động trả payload mới, không đổi bản gốc', () => {
    const p = payload([
      question({ options: opts('A. x', 'B. y') }),
      question({ stem_md: 'k', options: opts('C. Mác', 'Lênin') }),
    ]);
    const fixed = fixOptionPrefixes(p);
    expect(fixed.sections[0]?.questions.map((x) => x.options.map((o) => o.md))).toEqual([
      ['x', 'y'],
      ['C. Mác', 'Lênin'],
    ]);
    expect(p.sections[0]?.questions[0]?.options[0]?.md).toBe('A. x');
    expect(list(fixed)).toEqual([]);
  });
});

describe('W_LOW_CONFIDENCE', () => {
  it('câu có cờ ai_unsure', () => {
    expect(list(payload([question({ flags: ['ai_unsure'] })]))).toEqual([
      ['W_LOW_CONFIDENCE', 'sections[0].questions[0].confidence'],
    ]);
  });
});

describe('W_LOCK_SUGGEST', () => {
  it.each([
    'Tất cả các đáp án đều đúng',
    'Bao gồm tất cả các ý trên.',
    'Tất cả',
    'Cả A và B',
    'Cả A, B và C đều đúng.',
    'Bao gồm đầy đủ cả A, B và C.',
    'A và B đều đúng',
    'Cả 3 đáp án trên.',
    'Cả hai',
    'Cả ba phương án trên',
    'Không có đáp án nào đúng',
    'Không có phương án đúng',
    'Các đáp án trên đều sai',
    'All of the above',
    'Both A and C',
    'TAT CA DEU DUNG',
  ])('gợi ý khoá: %s', (md) => {
    expect(suggestsLock(opts('x', 'y', md))).toBe(true);
  });

  it.each([
    'Giải phóng con người trên tất cả các phương diện',
    'Sự phát triển tự do của tất cả mọi người',
    'Cả hệ thống chính trị', // "cả" + danh từ
    'Đáp án đúng là A',
    'Kiến thức lặp lại ở cả ba đề', // "cả ba" giữa câu, không nói về phương án
  ])('không gợi ý: %s', (md) => {
    expect(suggestsLock(opts('x', 'y', md))).toBe(false);
  });

  it('cảnh báo khi chưa khoá, sửa tự động bật lock_options', () => {
    const p = payload([
      question({ options: opts('x', 'y', 'Cả A và B') }),
      question({ stem_md: 'k' }),
    ]);
    expect(list(p)).toEqual([['W_LOCK_SUGGEST', 'sections[0].questions[0].lockOptions']]);
    const fixed = fixLockSuggestions(p);
    expect(fixed.sections[0]?.questions.map((x) => x.lock_options)).toEqual([true, false]);
    expect(list(fixed)).toEqual([]);
    expect(p.sections[0]?.questions[0]?.lock_options).toBe(false);
  });
});

describe('W_ANSWER_SKEW', () => {
  const many = (answers: string) =>
    [...answers].map((a, i) => question({ stem_md: `Câu ${i}`, answer: a }));

  it('> 60% đáp án single cùng một chữ cái (từ 10 câu)', () => {
    const w = collectWarnings(payload(many('aaaaaaabcd')));
    expect(w).toEqual([
      {
        code: 'W_ANSWER_SKEW',
        path: '',
        batch: null,
        params: { letter: 'A', count: 7, total: 10, percent: 70 },
      },
    ]);
  });

  it('không cảnh báo khi ≤ 60% hoặc dưới 10 câu', () => {
    expect(list(payload(many('aaaaaabcdd')))).toEqual([]);
    expect(list(payload(many('aaaaaaaaa')))).toEqual([]);
  });
});

describe('W_MISSING_ASSET', () => {
  it('asset: chưa có trong không gian (chỉ khi truyền danh sách)', () => {
    const q = question({
      stem_md: 'Xem ![h](asset:hinh-1.png) và ![h](asset:hinh-2.png)',
      options: opts('![](asset:pa.png)', 'y'),
      explanation_md: 'Ảnh <img src="asset:giai.png">',
    });
    expect(list(payload([q]))).toEqual([]);
    expect(list(payload([q]), { assets: ['hinh-1.png'] })).toEqual([
      ['W_MISSING_ASSET', 'sections[0].questions[0].stem'],
      ['W_MISSING_ASSET', 'sections[0].questions[0].options[0]'],
      ['W_MISSING_ASSET', 'sections[0].questions[0].explanation'],
    ]);
    expect(collectWarnings(payload([q]), { assets: ['hinh-1.png'] })[0]?.params).toEqual({
      name: 'hinh-2.png',
    });
  });

  it('assetRefs', () => {
    expect(assetRefs('![a](asset:x.png) [b]( asset:y/z.pdf ) asset:')).toEqual([
      'x.png',
      'y/z.pdf',
    ]);
    expect(assetRefs('Xem asset:hinh-1.png. Và [asset:b.png], myasset:c.png')).toEqual([
      'hinh-1.png',
      'b.png',
    ]);
  });
});
