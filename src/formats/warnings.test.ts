import { describe, expect, it } from 'vitest';
import type { ImportPayload, ImportQuestion } from '../features/quiz/types';
import { parseSvqf } from './svqf';
import {
  assetRefs,
  autoFixPayload,
  collectWarnings,
  explanationOnlyAssetRefs,
  fixMathDelimiters,
  fixMathDelimitersMd,
  fixNumericVariants,
  hasAiArtifacts,
  hasMathDelimiters,
  isValidAssetName,
  numericVariant,
  quizAssetRefs,
  renameQuizAssets,
  stripAiArtifacts,
  stripAiArtifactsMd,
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

describe('W_ASSET_NAME', () => {
  it('tên ảnh sai luật (hoa, dấu cách, dấu tiếng Việt) → W_ASSET_NAME thay vì W_MISSING_ASSET', () => {
    expect(isValidAssetName('p1-c2.png')).toBe(true);
    expect(isValidAssetName('Hình 1.png')).toBe(false);
    expect(isValidAssetName(`${'a'.repeat(121)}.png`)).toBe(false);
    const p = payload([
      question({ stem_md: '![h](asset:Hinh1.PNG) ![h](asset:hinh-2.png)' }),
      question({ explanation_md: '![h](asset:hình-3.png)' }),
    ]);
    expect(collectWarnings(p, { assets: [] }).map((w) => [w.code, w.path, w.params])).toEqual([
      ['W_ASSET_NAME', 'sections[0].questions[0].stem', { name: 'Hinh1.PNG' }],
      ['W_MISSING_ASSET', 'sections[0].questions[0].stem', { name: 'hinh-2.png' }],
      ['W_ASSET_NAME', 'sections[0].questions[1].explanation', { name: 'hình-3.png' }],
    ]);
    // Không truyền assets: vẫn báo tên sai, bỏ qua W_MISSING_ASSET.
    expect(list(p)).toEqual([
      ['W_ASSET_NAME', 'sections[0].questions[0].stem'],
      ['W_ASSET_NAME', 'sections[0].questions[1].explanation'],
    ]);
  });

  it('ảnh trong code không tính (cùng bộ dò với SVLF)', () => {
    expect(assetRefs('`asset:x.png` và\n```\n![a](asset:y.png)\n```\n![b](asset:z.png)')).toEqual([
      'z.png',
    ]);
  });
});

describe('ảnh của câu: quizAssetRefs, explanationOnlyAssetRefs, renameQuizAssets', () => {
  const q = question({
    stem_md: '![đề](asset:p1-c1.png)',
    options: opts('![a](asset:p1-c1-a.png)', 'Hai', '![đề](asset:p1-c1.png)'),
    explanation_md: '![giải](asset:p1-c1-giai.png) ![đề](asset:p1-c1.png) `asset:code.png`',
  });

  it('mặc định chỉ đề + phương án; includeExplanation thêm lời giải; không trùng', () => {
    expect(quizAssetRefs(q)).toEqual(['p1-c1.png', 'p1-c1-a.png']);
    expect(quizAssetRefs(q, { includeExplanation: true })).toEqual([
      'p1-c1.png',
      'p1-c1-a.png',
      'p1-c1-giai.png',
    ]);
    expect(explanationOnlyAssetRefs(q)).toEqual(['p1-c1-giai.png']);
    expect(explanationOnlyAssetRefs(question())).toEqual([]);
  });

  it('đổi tên ở mọi trường, bỏ qua code; Map hoặc object', () => {
    const p = renameQuizAssets(payload([q]), {
      'p1-c1.png': 'de-1-p1-c1.png',
      'code.png': 'x.png',
    });
    const r = p.sections[0]!.questions[0]!;
    expect(r.stem_md).toBe('![đề](asset:de-1-p1-c1.png)');
    expect(r.options[2]!.md).toBe('![đề](asset:de-1-p1-c1.png)');
    expect(r.explanation_md).toContain('![đề](asset:de-1-p1-c1.png)');
    expect(r.explanation_md).toContain('`asset:code.png`');
    const m = renameQuizAssets(payload([q]), new Map([['p1-c1-a.png', 'b.png']]));
    expect(m.sections[0]!.questions[0]!.options[0]!.md).toBe('![a](asset:b.png)');
  });
});

describe('W_SHARED_EXPLANATION_ASSET', () => {
  const p = payload([
    question({
      stem_md: '![đề](asset:chung-1.png)',
      explanation_md: '![giải](asset:chung-2.png) ![đề](asset:chung-1.png) ![r](asset:rieng.png)',
    }),
  ]);

  it('quiz kín: ảnh chỉ trong lời giải mà là ảnh dùng chung → cảnh báo', () => {
    const w = collectWarnings(p, {
      secretQuiz: true,
      sharedAssets: ['chung-1.png', 'chung-2.png'],
    });
    expect(w.map((x) => [x.code, x.path, x.params])).toEqual([
      [
        'W_SHARED_EXPLANATION_ASSET',
        'sections[0].questions[0].explanation',
        { name: 'chung-2.png' },
      ],
    ]);
  });

  it('quiz thường hoặc không có danh sách ảnh dùng chung → không báo', () => {
    expect(list(p, { sharedAssets: ['chung-2.png'] })).toEqual([]);
    expect(list(p, { secretQuiz: true })).toEqual([]);
  });
});

describe('W_MATH_DELIM', () => {
  it('\\( \\) và \\[ \\] ngoài code; bỏ qua code và \\\\(', () => {
    expect(hasMathDelimiters('Tính \\(x^2\\)')).toBe(true);
    expect(hasMathDelimiters('\\[\na+b\n\\]')).toBe(true);
    expect(hasMathDelimiters('`\\(x\\)`')).toBe(false);
    expect(hasMathDelimiters('```\n\\(x\\)\n```')).toBe(false);
    expect(hasMathDelimiters('$x$ và (ngoặc)')).toBe(false);
  });

  it('sửa: \\(x\\) → $x$, \\[x\\] → $$x$$ (nhiều dòng giữ dòng riêng), code giữ nguyên', () => {
    expect(fixMathDelimitersMd('Tính \\( x^2 \\) và \\[y\\]')).toBe('Tính $x^2$ và $$y$$');
    expect(fixMathDelimitersMd('\\[\na+b\n\\]')).toBe('$$\na+b\n$$');
    expect(fixMathDelimitersMd('`\\(x\\)` và \\(y\\)')).toBe('`\\(x\\)` và $y$');
    expect(fixMathDelimitersMd('không có gì')).toBe('không có gì');
  });

  it('cảnh báo theo trường; fixMathDelimiters xoá hết cảnh báo', () => {
    const p = payload([
      question({ stem_md: '\\(a\\)', options: opts('\\[b\\]', 'c'), explanation_md: '\\(d\\)' }),
    ]);
    expect(list(p)).toEqual([
      ['W_MATH_DELIM', 'sections[0].questions[0].stem'],
      ['W_MATH_DELIM', 'sections[0].questions[0].options[0]'],
      ['W_MATH_DELIM', 'sections[0].questions[0].explanation'],
    ]);
    const fixed = fixMathDelimiters(p);
    expect(list(fixed)).toEqual([]);
    expect(fixed.sections[0]!.questions[0]!.options[0]!.md).toBe('$$b$$');
  });
});

describe('W_AI_ARTIFACT', () => {
  it('nhận 【…】, [cite: …], [cite_start], :contentReference[oaicite:N]{index=N}', () => {
    expect(hasAiArtifacts('Câu hỏi【4:0†nguồn】')).toBe(true);
    expect(hasAiArtifacts('Đáp án [cite: 3].')).toBe(true);
    expect(hasAiArtifacts('[cite_start]Đề')).toBe(true);
    expect(hasAiArtifacts('x:contentReference[oaicite:1]{index=1}')).toBe(true);
    expect(hasAiArtifacts('mảng [1, 2] và `【x】`')).toBe(false);
  });

  it('bỏ dấu và khoảng trắng nó để lại; code giữ nguyên', () => {
    expect(stripAiArtifactsMd('Đáp án là A [cite: 3].')).toBe('Đáp án là A.');
    expect(stripAiArtifactsMd('[cite_start]Đề  bài【4:0†x】 hay')).toBe('Đề bài hay');
    expect(stripAiArtifactsMd('`【x】` giữ')).toBe('`【x】` giữ');
  });

  it('cảnh báo theo trường; stripAiArtifacts xoá hết cảnh báo', () => {
    const p = payload([question({ stem_md: 'Đề [cite: 1]', explanation_md: 'Giải【1†a】' })]);
    expect(list(p)).toEqual([
      ['W_AI_ARTIFACT', 'sections[0].questions[0].stem'],
      ['W_AI_ARTIFACT', 'sections[0].questions[0].explanation'],
    ]);
    expect(list(stripAiArtifacts(p))).toEqual([]);
  });
});

describe('W_NUMERIC_VARIANT', () => {
  it.each([
    ['0,5', '0.5'],
    ['0.5', '0,5'],
    ['-2,25', '-2.25'],
    ['0,125', '0.125'],
    ['3', null],
    ['1.000', null],
    ['12,500', null],
    ['1/2', null],
    ['abc', null],
  ])('numericVariant(%s) = %s', (a, v) => {
    expect(numericVariant(a)).toBe(v);
  });

  const st = (answer: string[]) =>
    question({ type: 'short_text', stem_md: answer.join(' / '), options: [], answer });

  it('short_text thiếu cách viết → cảnh báo kèm tham số; đủ thì không', () => {
    const p = payload([st(['0,5']), st(['0,5', '0.5']), st(['1.000'])]);
    expect(collectWarnings(p).map((w) => [w.code, w.path, w.params])).toEqual([
      ['W_NUMERIC_VARIANT', 'sections[0].questions[0].answer', { answer: '0,5', variant: '0.5' }],
    ]);
  });

  it('sửa: thêm cách viết thiếu, không vượt 20 đáp án', () => {
    const fixed = fixNumericVariants(payload([st(['0,5', 'nửa'])]));
    expect(fixed.sections[0]!.questions[0]!.answer).toEqual(['0,5', 'nửa', '0.5']);
    const full = Array.from({ length: 19 }, (_, i) => `t${i}`);
    const capped = fixNumericVariants(payload([st(['0,5', '1,5', ...full.slice(0, 17)])]));
    expect(capped.sections[0]!.questions[0]!.answer).toHaveLength(20);
    expect(capped.sections[0]!.questions[0]!.answer).toContain('0.5');
    expect(capped.sections[0]!.questions[0]!.answer).not.toContain('1.5');
    const at20 = payload([st(['0,5', ...full])]);
    expect(fixNumericVariants(at20).sections[0]!.questions[0]!.answer).toHaveLength(20);
  });

  it('chỉ báo những cách viết còn chỗ thêm: đủ 20 đáp án thì không báo, 19 thì báo một', () => {
    const full = Array.from({ length: 19 }, (_, i) => `t${i}`);
    expect(collectWarnings(payload([st(['0,5', ...full])]))).toEqual([]);
    const at19 = collectWarnings(payload([st(['0,5', '1,5', ...full.slice(0, 17)])]));
    expect(at19.map((w) => [w.code, w.params])).toEqual([
      ['W_NUMERIC_VARIANT', { answer: '0,5', variant: '0.5' }],
    ]);
  });
});

describe('answerKey: bảng đáp án SVAF', () => {
  it('bỏ W_DUP_STEM, W_DUP_OPTION, W_PREFIX, W_LOCK_SUGGEST; giữ cảnh báo khác', () => {
    const q = (n: number) =>
      question({
        number: n,
        stem_md: 'Câu 1',
        options: opts('A', 'A', 'Tất cả đều đúng', 'D.'),
        flags: n === 2 ? ['ai_unsure'] : [],
      });
    const p = payload([q(1), q(2)], [q(1)]);
    expect(list(p).some(([c]) => c === 'W_DUP_STEM')).toBe(true);
    expect(list(p, { answerKey: true })).toEqual([
      ['W_LOW_CONFIDENCE', 'sections[0].questions[1].confidence'],
    ]);
  });
});

describe('autoFixPayload', () => {
  it('chạy mọi bản sửa: tiền tố, khoá, số trùng, dấu công thức, trích dẫn, cách viết số', () => {
    const p = payload([
      question({ number: 1, options: opts('A. x', 'B. y', 'C. Cả A và B') }),
      question({ number: 1, stem_md: 'Tính \\(x\\) [cite: 2]' }),
      question({ type: 'short_text', stem_md: 'Số?', options: [], answer: ['2,5'] }),
    ]);
    expect(list(p).map(([c]) => c)).toEqual(
      expect.arrayContaining([
        'W_PREFIX',
        'W_LOCK_SUGGEST',
        'W_NUMBER_GAP',
        'W_MATH_DELIM',
        'W_AI_ARTIFACT',
        'W_NUMERIC_VARIANT',
      ]),
    );
    const fixed = autoFixPayload(p);
    expect(list(fixed)).toEqual([]);
    expect(fixed.sections[0]!.questions[1]!.stem_md).toBe('Tính $x$');
    expect(fixed.sections[0]!.questions[2]!.answer).toEqual(['2,5', '2.5']);
  });

  it('answerKey: giữ nguyên số câu trùng (số nối đáp án với câu in trên đề)', () => {
    const p = payload([
      question({ number: 1, stem_md: 'Câu 1' }),
      question({ number: 2, stem_md: 'Câu 2' }),
      question({ number: 2, stem_md: 'Câu 2', explanation_md: 'Vì \\(x\\)' }),
    ]);
    const fixed = autoFixPayload(p, { answerKey: true });
    expect(fixed.sections[0]!.questions.map((q) => q.number)).toEqual([1, 2, 2]);
    expect(fixed.sections[0]!.questions[2]!.explanation_md).toBe('Vì $x$');
    expect(autoFixPayload(p).sections[0]!.questions.map((q) => q.number)).toEqual([1, 2, null]);
  });
});
