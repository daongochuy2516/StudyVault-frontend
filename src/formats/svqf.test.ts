import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import shortTextAnswersJson from '../test/fixtures/short-text-answers.json?raw';
import { describeIssuePath, parsePath, pathToString } from './issues';
import {
  SVQF_LIMITS,
  TRUE_FALSE_LABELS,
  TRUE_FALSE_OPTIONS,
  letterToOptionId,
  normalizeSectionKey,
  isShortTextAnswerEmpty,
  optionIdToLetter,
  parseSvqf,
  payloadToSvqf,
} from './svqf';

type Q = Record<string, unknown>;

const q = (over: Q = {}): Q => ({
  stem: 'Câu hỏi?',
  options: ['Một', 'Hai', 'Ba', 'Bốn'],
  answer: 'A',
  ...over,
});

const doc = (questions: Q[], section: Q = {}, root: Q = {}) => ({
  format: 'studyvault.quiz',
  version: 1,
  sections: [{ key: 'p1', title: 'Phần 1', questions, ...section }],
  ...root,
});

const codes = (r: { errors: { code: string; path: string }[] }) =>
  r.errors.map((e) => [e.code, e.path]);

// Ví dụ chép nguyên từ 07-content-formats.md §1.1 (prompt mẫu cũng chép đoạn này).
const SPEC_EXAMPLE = {
  format: 'studyvault.quiz',
  version: 1,
  title: 'Triết học Mác – Lênin · Giữa kỳ 1',
  language: 'vi',
  sections: [
    {
      key: 'p1',
      title: 'Phần 1',
      description: 'Bài tập hỏi đáp Phần 1',
      questions: [
        {
          n: 1,
          stem: 'Hình thức tồn tại của vật chất là gì?',
          options: [
            'Không gian, thời gian',
            'Vận động, phát triển',
            'Nguyên nhân, kết quả',
            'Linh hồn, ý niệm',
          ],
          answer: 'A',
          explanation:
            'Vận động là **phương thức** tồn tại; không gian và thời gian là **hình thức** tồn tại.',
          source: 'Đề cương tr. 3',
        },
        {
          n: 2,
          type: 'multiple',
          stem: 'Những phạm trù nào thuộc cặp phạm trù của phép biện chứng duy vật?',
          options: [
            'Cái chung – cái riêng',
            'Vật chất – ý thức',
            'Nguyên nhân – kết quả',
            'Tồn tại – tư duy',
          ],
          answer: ['A', 'C'],
        },
        {
          n: 3,
          type: 'true_false',
          stem: 'Ý thức có trước, vật chất có sau là quan điểm duy vật.',
          answer: false,
        },
        {
          n: 4,
          stem: 'Điều kiện ra đời của triết học?',
          options: ['Nguồn gốc nhận thức', 'Nguồn gốc xã hội', 'Cả A và B', 'Không có đáp án đúng'],
          answer: 'C',
          lockOptions: true,
          confidence: 'low',
          note: 'Tài liệu không ghi đáp án câu này, đáp án do AI suy luận.',
        },
      ],
    },
  ],
};

describe('chữ cái ↔ id phương án', () => {
  it('A…J ↔ a…j', () => {
    expect(letterToOptionId('A')).toBe('a');
    expect(letterToOptionId(' j ')).toBe('j');
    expect(letterToOptionId('c')).toBe('c');
    expect(letterToOptionId('K')).toBeNull();
    expect(optionIdToLetter('b')).toBe('B');
    expect(optionIdToLetter('z')).toBeNull();
  });

  it('nhãn Đúng/Sai dùng chung', () => {
    expect(TRUE_FALSE_OPTIONS).toEqual([
      { id: 'a', md: TRUE_FALSE_LABELS.true },
      { id: 'b', md: TRUE_FALSE_LABELS.false },
    ]);
    expect(TRUE_FALSE_LABELS).toEqual({ true: 'Đúng', false: 'Sai' });
  });
});

describe('parseSvqf: ví dụ trong đặc tả', () => {
  it('hợp lệ, chuyển đúng sang ImportPayload', () => {
    const r = parseSvqf(SPEC_EXAMPLE);
    expect(r.errors).toEqual([]);
    expect(r.data).toEqual({
      title: 'Triết học Mác – Lênin · Giữa kỳ 1',
      language: 'vi',
      sections: [
        {
          key: 'p1',
          title: 'Phần 1',
          description: 'Bài tập hỏi đáp Phần 1',
          questions: [
            {
              number: 1,
              type: 'single',
              stem_md: 'Hình thức tồn tại của vật chất là gì?',
              options: [
                { id: 'a', md: 'Không gian, thời gian' },
                { id: 'b', md: 'Vận động, phát triển' },
                { id: 'c', md: 'Nguyên nhân, kết quả' },
                { id: 'd', md: 'Linh hồn, ý niệm' },
              ],
              answer: 'a',
              explanation_md:
                'Vận động là **phương thức** tồn tại; không gian và thời gian là **hình thức** tồn tại.',
              lock_options: false,
              tags: [],
              difficulty: null,
              source_ref: 'Đề cương tr. 3',
              flags: [],
            },
            expect.objectContaining({ number: 2, type: 'multiple', answer: ['a', 'c'] }),
            expect.objectContaining({
              number: 3,
              type: 'true_false',
              options: [
                { id: 'a', md: 'Đúng' },
                { id: 'b', md: 'Sai' },
              ],
              answer: 'b',
            }),
            expect.objectContaining({
              number: 4,
              answer: 'c',
              lock_options: true,
              flags: ['ai_unsure'],
            }),
          ],
        },
      ],
    });
    expect(r.warnings.map((w) => [w.code, w.path])).toEqual([
      ['W_LOW_CONFIDENCE', 'sections[0].questions[3].confidence'],
    ]);
    expect(r.notes).toEqual([
      {
        path: 'sections[0].questions[3].note',
        text: 'Tài liệu không ghi đáp án câu này, đáp án do AI suy luận.',
      },
    ]);
  });

  it('true_false: answer true → a', () => {
    const r = parseSvqf(doc([{ type: 'true_false', stem: 'Đúng không?', answer: true }]));
    expect(r.data?.sections[0]?.questions[0]).toMatchObject({
      answer: 'a',
      options: TRUE_FALSE_OPTIONS,
    });
  });

  it('short_text: giữ mảng đáp án, bỏ trùng, options rỗng', () => {
    const r = parseSvqf(
      doc([
        {
          type: 'short_text',
          stem: 'Ai?',
          answer: ['Hồ Chí Minh', ' Nguyễn Ái Quốc ', 'Hồ Chí Minh'],
        },
      ]),
    );
    expect(r.data?.sections[0]?.questions[0]).toMatchObject({
      options: [],
      answer: ['Hồ Chí Minh', 'Nguyễn Ái Quốc'],
    });
  });

  it('multiple: đáp án chuẩn hoá thành id sắp xếp, chữ thường được chấp nhận', () => {
    const r = parseSvqf(doc([q({ type: 'multiple', answer: ['d', 'B'] })]));
    expect(r.data?.sections[0]?.questions[0]?.answer).toEqual(['b', 'd']);
  });

  it('cắt khoảng trắng, null coi như không có, language mặc định vi, title null', () => {
    const r = parseSvqf(
      doc([
        q({
          stem: '  Đề  ',
          options: [' x ', 'y'],
          explanation: '  ',
          source: null,
          tags: [' a ', '', 'a'],
        }),
      ]),
    );
    expect(r.errors).toEqual([]);
    expect(r.data).toMatchObject({ title: null, language: 'vi' });
    expect(r.data?.sections[0]?.questions[0]).toMatchObject({
      stem_md: 'Đề',
      options: [
        { id: 'a', md: 'x' },
        { id: 'b', md: 'y' },
      ],
      explanation_md: null,
      source_ref: null,
      tags: ['a'],
      number: null,
    });
  });

  it('language: viết thường, phải khớp check quizzes.language', () => {
    expect(parseSvqf(doc([q()], {}, { language: 'EN-us' })).data?.language).toBe('en-us');
    expect(parseSvqf(doc([q()], {}, { language: '' })).data?.language).toBe('vi');
    expect(codes(parseSvqf(doc([q()], {}, { language: 'Vietnamese' })))).toEqual([
      ['E_INVALID', 'language'],
    ]);
  });

  it('khoá "__proto__" từ JSON không thay được trường gốc', () => {
    const raw = JSON.parse(
      '{"__proto__": {"format": "studyvault.quiz", "version": 1}, "sections": [{"title": "t", "questions": [{"stem": "s", "options": ["a", "b"], "answer": "A"}]}]}',
    ) as unknown;
    expect(codes(parseSvqf(raw))).toEqual([
      ['E_FORMAT', 'format'],
      ['E_FORMAT', 'version'],
    ]);
  });

  it('chuỗi NFD trong đối tượng được chuẩn hoá NFC', () => {
    const r = parseSvqf(doc([q({ stem: 'Vật chất'.normalize('NFD') })]));
    expect(r.data?.sections[0]?.questions[0]?.stem_md).toBe('Vật chất'.normalize('NFC'));
  });
});

describe('parseSvqf: lỗi', () => {
  it('E_FORMAT: thiếu / sai format, version, không phải đối tượng', () => {
    expect(codes(parseSvqf({ ...doc([q()]), format: 'quiz' }))).toEqual([['E_FORMAT', 'format']]);
    const noFormat: Q = doc([q()]);
    delete noFormat.format;
    expect(codes(parseSvqf(noFormat))).toEqual([['E_FORMAT', 'format']]);
    expect(codes(parseSvqf({ ...doc([q()]), version: 2 }))).toEqual([['E_FORMAT', 'version']]);
    expect(codes(parseSvqf('chuỗi'))).toEqual([['E_FORMAT', '']]);
    expect(codes(parseSvqf(null))).toEqual([['E_FORMAT', '']]);
    expect(codes(parseSvqf([]))).toEqual([['E_FORMAT', '']]);
  });

  it('E_REQUIRED: thiếu trường bắt buộc', () => {
    expect(codes(parseSvqf({ format: 'studyvault.quiz', version: 1 }))).toEqual([
      ['E_REQUIRED', 'sections'],
    ]);
    expect(codes(parseSvqf({ format: 'studyvault.quiz', version: 1, sections: [] }))).toEqual([
      ['E_REQUIRED', 'sections'],
    ]);
    expect(codes(parseSvqf(doc([], { title: undefined })))).toEqual([
      ['E_REQUIRED', 'sections[0].title'],
      ['E_REQUIRED', 'sections[0].questions'],
    ]);
    expect(codes(parseSvqf(doc([q()], { title: '   ' })))).toEqual([
      ['E_REQUIRED', 'sections[0].title'],
    ]);
    expect(codes(parseSvqf(doc([q({ stem: undefined })])))).toEqual([
      ['E_REQUIRED', 'sections[0].questions[0].stem'],
    ]);
    expect(codes(parseSvqf(doc([q({ options: undefined })])))).toEqual([
      ['E_REQUIRED', 'sections[0].questions[0].options'],
    ]);
    expect(codes(parseSvqf(doc([q({ answer: undefined })])))).toEqual([
      ['E_REQUIRED', 'sections[0].questions[0].answer'],
    ]);
    expect(codes(parseSvqf(doc([q({ type: 'multiple', answer: [] })])))).toEqual([
      ['E_REQUIRED', 'sections[0].questions[0].answer'],
    ]);
    expect(
      codes(parseSvqf(doc([q({ type: 'short_text', options: undefined, answer: [] })]))),
    ).toEqual([['E_REQUIRED', 'sections[0].questions[0].answer']]);
  });

  it('E_INVALID: sai kiểu / giá trị ở trường tuỳ chọn', () => {
    const r = parseSvqf(
      doc([q({ type: 'essay', difficulty: 4, tags: 'a', n: 0, lockOptions: 'yes' })]),
    );
    expect(codes(r).sort()).toEqual(
      [
        ['E_INVALID', 'sections[0].questions[0].type'],
        ['E_INVALID', 'sections[0].questions[0].difficulty'],
        ['E_INVALID', 'sections[0].questions[0].tags'],
        ['E_INVALID', 'sections[0].questions[0].n'],
        ['E_INVALID', 'sections[0].questions[0].lockOptions'],
      ].sort(),
    );
    expect(codes(parseSvqf(doc([q({ options: [{ id: 'a', md: 'x' }, 'y'] })])))).toEqual([
      ['E_INVALID', 'sections[0].questions[0].options[0]'],
    ]);
  });

  it('E_OPTIONS_COUNT: ngoài 2–10 với single / multiple', () => {
    const one = parseSvqf(doc([q({ options: ['Chỉ một'] })]));
    expect(one.errors).toEqual([
      {
        code: 'E_OPTIONS_COUNT',
        path: 'sections[0].questions[0].options',
        batch: 0,
        params: { count: 1, min: 2, max: 10 },
      },
    ]);
    const eleven = Array.from({ length: 11 }, (_, i) => `PA ${i}`);
    expect(
      codes(parseSvqf(doc([q({ type: 'multiple', options: eleven, answer: ['A'] })]))),
    ).toEqual([['E_OPTIONS_COUNT', 'sections[0].questions[0].options']]);
    // true_false / short_text bỏ qua options
    expect(
      parseSvqf(doc([q({ type: 'true_false', options: ['x'], answer: true })])).errors,
    ).toEqual([]);
  });

  it('E_ANSWER_RANGE: chữ cái vượt số phương án', () => {
    const r = parseSvqf(doc([q({ options: ['x', 'y', 'z'], answer: 'D' })]));
    expect(r.errors).toEqual([
      {
        code: 'E_ANSWER_RANGE',
        path: 'sections[0].questions[0].answer',
        batch: 0,
        params: { letter: 'D', optionCount: 3 },
      },
    ]);
    expect(codes(parseSvqf(doc([q({ type: 'multiple', answer: ['A', 'E'] })])))).toEqual([
      ['E_ANSWER_RANGE', 'sections[0].questions[0].answer[1]'],
    ]);
  });

  it('E_ANSWER_TYPE: kiểu answer không khớp type', () => {
    const cases: [Q, string][] = [
      [q({ answer: 1 }), 'answer'],
      [q({ answer: ['A'] }), 'answer'],
      [q({ answer: 'Không gian' }), 'answer'],
      [q({ type: 'multiple', answer: 'A' }), 'answer'],
      [q({ type: 'multiple', answer: ['A', 2] }), 'answer[1]'],
      [q({ type: 'multiple', answer: ['A', 'a'] }), 'answer[1]'],
      [{ type: 'true_false', stem: 'x', answer: 'A' }, 'answer'],
      [{ type: 'short_text', stem: 'x', answer: 'Hà Nội' }, 'answer'],
      [{ type: 'short_text', stem: 'x', answer: ['a', 1] }, 'answer'],
    ];
    for (const [question, field] of cases) {
      expect(codes(parseSvqf(doc([question])))).toEqual([
        ['E_ANSWER_TYPE', `sections[0].questions[0].${field}`],
      ]);
    }
    const dup = parseSvqf(doc([q({ type: 'multiple', answer: ['B', 'b'] })]));
    expect(dup.errors[0]?.params).toMatchObject({ reason: 'duplicate', letter: 'B' });
  });

  it('E_EMPTY: đề hoặc phương án rỗng sau khi bỏ khoảng trắng', () => {
    expect(codes(parseSvqf(doc([q({ stem: '  \n ' })])))).toEqual([
      ['E_EMPTY', 'sections[0].questions[0].stem'],
    ]);
    expect(codes(parseSvqf(doc([q({ options: ['x', ' '] })])))).toEqual([
      ['E_EMPTY', 'sections[0].questions[0].options[1]'],
    ]);
    expect(codes(parseSvqf(doc([{ type: 'short_text', stem: 'x', answer: ['a', ' '] }])))).toEqual([
      ['E_EMPTY', 'sections[0].questions[0].answer[1]'],
    ]);
  });

  it('E_EMPTY (reason normalized): đáp án short_text chuẩn hoá ra rỗng như lúc chấm', () => {
    // Chỉ dấu kết hợp, NEL, U+001C: trim() của JS giữ lại, normalizeShortText / server bỏ hết.
    // '\ufeff\u0301': trim() bỏ U+FEFF đầu chuỗi, bản lưu là '\u0301'.
    for (const bad of [
      '\u0301',
      '\u0300\u0323',
      '\u0085',
      '\u001c',
      ' \u0301 \u0085 ',
      '\ufeff\u0301',
    ]) {
      const r = parseSvqf(doc([{ type: 'short_text', stem: 'x', answer: ['Hà Nội', bad] }]));
      expect(codes(r)).toEqual([['E_EMPTY', 'sections[0].questions[0].answer[1]']]);
      expect(r.errors[0]?.params).toEqual({ reason: 'normalized' });
    }
    // Chữ có dấu, chữ viết khác, ký hiệu: chuẩn hoá vẫn còn ký tự → hợp lệ.
    for (const good of ['đ', 'É', 'ΟΔΟΣ', '-', '1', '\u0301a']) {
      const r = parseSvqf(doc([{ type: 'short_text', stem: 'x', answer: [good] }]));
      expect(codes(r)).toEqual([]);
    }
  });

  it('khớp trigger questions_short_text_check: cùng các ca trong 013_srs.test.sql', () => {
    // src/test/fixtures/short-text-answers.json chép các ca `tests.reason(tests.stq('<mảng đáp án
    // JSON>' …)), '<kết quả>'` của supabase/tests/013_srs.test.sql (repo backend; CI backend so hai
    // bản): 'ok' thì server ghi được, 'invalid_question:answer' thì bị từ chối. Client phải ra
    // đúng như vậy.
    const cases = z
      .array(z.object({ answer: z.array(z.string()), expect: z.string() }))
      .parse(JSON.parse(shortTextAnswersJson));
    expect(cases.length).toBeGreaterThanOrEqual(4);
    expect(new Set(cases.map((c) => c.expect))).toEqual(new Set(['ok', 'invalid_question:answer']));
    const issues = (answer: string[]) =>
      parseSvqf(doc([{ type: 'short_text', stem: 'x', answer }])).errors.map((e) => [
        e.code,
        e.params,
      ]);
    expect(cases.map((c) => issues(c.answer))).toEqual(
      cases.map((c) => (c.expect === 'ok' ? [] : [['E_EMPTY', { reason: 'normalized' }]])),
    );
  });

  it('isShortTextAnswerEmpty khớp normalizeShortText của bộ chấm', () => {
    expect(isShortTextAnswerEmpty('\u0301')).toBe(true);
    expect(isShortTextAnswerEmpty('\u2028\u3000')).toBe(true);
    expect(isShortTextAnswerEmpty('')).toBe(true);
    expect(isShortTextAnswerEmpty('a')).toBe(false);
    // U+FEFF không phải khoảng trắng ở server (khác \s của JS): còn ký tự.
    expect(isShortTextAnswerEmpty('\ufeff')).toBe(false);
  });

  it('E_LIMIT: vượt độ dài / số lượng', () => {
    const long = (n: number) => 'x'.repeat(n + 1);
    const cases: [Q, string][] = [
      [q({ stem: long(SVQF_LIMITS.stem) }), 'questions[0].stem'],
      [q({ options: [long(SVQF_LIMITS.option), 'y'] }), 'questions[0].options[0]'],
      [q({ explanation: long(SVQF_LIMITS.explanation) }), 'questions[0].explanation'],
      [q({ source: long(SVQF_LIMITS.source) }), 'questions[0].source'],
      [q({ tags: [long(SVQF_LIMITS.tag)] }), 'questions[0].tags[0]'],
      [
        q({ tags: Array.from({ length: SVQF_LIMITS.tags + 1 }, (_, i) => `t${i}`) }),
        'questions[0].tags',
      ],
      [
        { type: 'short_text', stem: 'x', answer: [long(SVQF_LIMITS.shortTextAnswer)] },
        'questions[0].answer[0]',
      ],
    ];
    for (const [question, field] of cases) {
      expect(codes(parseSvqf(doc([question])))).toEqual([['E_LIMIT', `sections[0].${field}`]]);
    }
    expect(codes(parseSvqf(doc([q()], { title: long(SVQF_LIMITS.sectionTitle) })))).toEqual([
      ['E_LIMIT', 'sections[0].title'],
    ]);
    expect(
      codes(parseSvqf(doc([q()], { description: long(SVQF_LIMITS.sectionDescription) }))),
    ).toEqual([['E_LIMIT', 'sections[0].description']]);
    const tooMany = Array.from({ length: SVQF_LIMITS.questionsPerImport + 1 }, () => q());
    const r = parseSvqf(doc(tooMany));
    expect(r.errors).toEqual([
      { code: 'E_LIMIT', path: '', batch: null, params: { count: 2001, max: 2000 } },
    ]);
    const stemErr = parseSvqf(doc([q({ stem: long(SVQF_LIMITS.stem) })])).errors[0];
    expect(stemErr?.params).toEqual({ max: SVQF_LIMITS.stem });
  });

  it('báo lỗi nhiều câu cùng lúc, có dữ liệu thì không trả data', () => {
    const r = parseSvqf(doc([q({ stem: '' }), q(), q({ answer: 'Z' })]));
    expect(codes(r)).toEqual([
      ['E_EMPTY', 'sections[0].questions[0].stem'],
      ['E_ANSWER_TYPE', 'sections[0].questions[2].answer'],
    ]);
    expect(r.data).toBeNull();
    expect(r.warnings).toEqual([]);
  });

  it('lỗi ở gốc vẫn kiểm tiếp các phần', () => {
    const r = parseSvqf({ ...doc([q({ stem: '' })]), version: 3 });
    expect(codes(r)).toEqual([
      ['E_FORMAT', 'version'],
      ['E_EMPTY', 'sections[0].questions[0].stem'],
    ]);
  });
});

describe('parseSvqf: nhiều lô', () => {
  it('gộp theo key, nối câu theo thứ tự lô, lỗi ghi đúng lô', () => {
    const b1 = doc([q({ n: 1, stem: 'C1' }), q({ n: 2, stem: 'C2' })], {}, { title: 'Quiz' });
    const b2 = {
      format: 'studyvault.quiz',
      version: 1,
      sections: [
        { key: 'p2', title: 'Phần 2', questions: [q({ n: 1, stem: 'D1' })] },
        {
          key: 'p1',
          title: 'Phần 1 (tiếp)',
          description: 'Mô tả',
          questions: [q({ n: 3, stem: 'C3' })],
        },
      ],
    };
    const r = parseSvqf([b1, b2]);
    expect(r.errors).toEqual([]);
    expect(r.data?.title).toBe('Quiz');
    expect(
      r.data?.sections.map((s) => [
        s.key,
        s.title,
        s.description,
        s.questions.map((x) => x.stem_md),
      ]),
    ).toEqual([
      ['p1', 'Phần 1', 'Mô tả', ['C1', 'C2', 'C3']],
      ['p2', 'Phần 2', null, ['D1']],
    ]);
    expect(r.warnings.filter((w) => w.code === 'W_NUMBER_GAP')).toEqual([]);

    const bad = parseSvqf([b1, doc([q({ answer: 'Z' })])]);
    expect(bad.errors).toMatchObject([
      { code: 'E_ANSWER_TYPE', batch: 1, path: 'sections[0].questions[0].answer' },
    ]);
  });

  it('không có key: gộp theo tiêu đề (không dấu, không phân biệt hoa thường), key sinh từ tiêu đề', () => {
    const b1 = doc([q({ stem: 'A1' })], { key: undefined, title: 'Chương 1: Vật chất' });
    const b2 = doc([q({ stem: 'A2' })], { key: null, title: 'chuong 1:  vat chat' });
    const b3 = doc([q({ stem: 'B1' })], { key: undefined, title: 'Chương 1 – Vật chất' });
    const r = parseSvqf([b1, b2, b3]);
    expect(r.data?.sections.map((s) => [s.key, s.questions.length])).toEqual([
      ['chuong-1-vat-chat', 2],
      ['chuong-1-vat-chat-2', 1],
    ]);
  });

  it('phần không key trùng tiêu đề với phần có key thì gộp vào phần có key', () => {
    const r = parseSvqf([doc([q({ stem: 'x' })]), doc([q({ stem: 'y' })], { key: undefined })]);
    expect(r.data?.sections.map((s) => [s.key, s.questions.length])).toEqual([['p1', 2]]);
  });

  it('key không hợp lệ được chuẩn hoá; tiêu đề không có chữ latinh thì sinh s{n}', () => {
    expect(normalizeSectionKey('P1')).toBe('p1');
    expect(normalizeSectionKey('Phần 1')).toBe('phan-1');
    expect(normalizeSectionKey('!!!')).toBe('');
    expect(normalizeSectionKey('x'.repeat(40))).toHaveLength(32);
    const r = parseSvqf(doc([q()], { key: undefined, title: '第一章' }));
    expect(r.data?.sections[0]?.key).toBe('s1');
  });

  it('lô đầu không key, lô sau ghi key cùng tiêu đề → gộp và nhận key đó', () => {
    const r = parseSvqf([
      doc([q({ stem: 'x' })], { key: undefined }),
      doc([q({ stem: 'y' })], { key: 'p1' }),
      doc([q({ stem: 'z' })], { key: undefined }),
    ]);
    expect(r.data?.sections.map((s) => [s.key, s.questions.length])).toEqual([['p1', 3]]);
  });

  it(`E_LIMIT: quá ${SVQF_LIMITS.sections} phần sau khi gộp`, () => {
    const sections = Array.from({ length: SVQF_LIMITS.sections + 1 }, (_, i) => ({
      key: `s${i}`,
      title: `Phần ${i}`,
      questions: [q({ stem: `c${i}` })],
    }));
    const r = parseSvqf({ format: 'studyvault.quiz', version: 1, sections });
    expect(r.data).toBeNull();
    expect(r.errors).toEqual([
      {
        code: 'E_LIMIT',
        path: 'sections',
        batch: null,
        params: { count: SVQF_LIMITS.sections + 1, max: SVQF_LIMITS.sections },
      },
    ]);
  });

  it('ghi chú lấy đường dẫn trong payload đã gộp', () => {
    const r = parseSvqf([doc([q({ stem: 'x' })]), doc([q({ stem: 'y', note: 'Xem lại' })])]);
    expect(r.notes).toEqual([{ path: 'sections[0].questions[1].note', text: 'Xem lại' }]);
  });
});

describe('payloadToSvqf', () => {
  it('đổi id → chữ cái theo vị trí, kể cả khi id không theo thứ tự', () => {
    const svqf = payloadToSvqf({
      title: null,
      language: 'vi',
      sections: [
        {
          key: 'p1',
          title: 'P',
          description: null,
          questions: [
            {
              number: null,
              type: 'multiple',
              stem_md: 'S',
              options: [
                { id: 'c', md: 'x' },
                { id: 'a', md: 'y' },
                { id: 'b', md: 'z' },
              ],
              answer: ['a', 'c'],
              explanation_md: null,
              lock_options: false,
              tags: [],
              difficulty: 2,
              source_ref: null,
              flags: ['ai_unsure', 'duplicate'],
            },
          ],
        },
      ],
    });
    expect(svqf.sections[0]?.questions[0]).toEqual({
      type: 'multiple',
      stem: 'S',
      options: ['x', 'y', 'z'],
      answer: ['B', 'A'],
      difficulty: 2,
      confidence: 'low',
    });
  });

  it('round-trip SVQF → payload → SVQF → payload ổn định', () => {
    const first = parseSvqf(SPEC_EXAMPLE);
    const exported = JSON.parse(JSON.stringify(payloadToSvqf(first.data!))) as unknown;
    const second = parseSvqf(exported);
    expect(second.errors).toEqual([]);
    expect(second.data).toEqual(first.data);
  });
});

describe('đường dẫn lỗi', () => {
  it('chuỗi ↔ mảng', () => {
    expect(pathToString(['sections', 0, 'questions', 12, 'answer'])).toBe(
      'sections[0].questions[12].answer',
    );
    expect(parsePath('sections[0].questions[12].options[3]')).toEqual([
      'sections',
      0,
      'questions',
      12,
      'options',
      3,
    ]);
    expect(pathToString([])).toBe('');
  });

  it('describeIssuePath → vị trí đếm từ 1 cho giao diện', () => {
    expect(describeIssuePath('sections[0].questions[12].answer')).toEqual({
      section: 1,
      question: 13,
      field: 'answer',
      index: null,
    });
    expect(describeIssuePath('sections[1].questions[0].options[2]')).toEqual({
      section: 2,
      question: 1,
      field: 'options',
      index: 3,
    });
    expect(describeIssuePath('sections[0].title')).toEqual({
      section: 1,
      question: null,
      field: 'title',
      index: null,
    });
    expect(describeIssuePath('version')).toEqual({
      section: null,
      question: null,
      field: 'version',
      index: null,
    });
    expect(describeIssuePath('')).toEqual({
      section: null,
      question: null,
      field: null,
      index: null,
    });
    // Đường dẫn của QUIZ_DATA cũ quy về tên SVQF
    expect(describeIssuePath('banks[2].qs[4].a')).toEqual({
      section: 3,
      question: 5,
      field: 'answer',
      index: null,
    });
  });
});
