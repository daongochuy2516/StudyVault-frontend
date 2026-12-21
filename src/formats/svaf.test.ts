import { describe, expect, it } from 'vitest';
import { buildFixPrompt } from '../ai/fixPrompt';
import { issueMessage } from '../features/admin/quiz/issueText';
import { parseQuizInput } from './index';
import {
  EMPTY_SVAF_META,
  SVAF_FORMAT,
  SVAF_LIMITS,
  SVAF_VERSION,
  answerKeyStem,
  labelFromStem,
  pageFromSourceRef,
  pageSourceRef,
  parseAnswerKey,
  parseAnswerKeyInput,
  payloadToSvaf,
  removePagesFromAnswerKey,
  svafToSvqf,
} from './svaf';
import { SVQF_FORMAT } from './svqf';

const key = (sections: unknown[], extra: Record<string, unknown> = {}) => ({
  format: SVAF_FORMAT,
  version: SVAF_VERSION,
  language: 'vi',
  ...extra,
  sections,
});

/** Bố cục đề THPT: phần I 4 phương án, phần II đúng / sai theo ý, phần III trả lời ngắn. */
const THPT = key(
  [
    {
      key: 'p1',
      title: 'Phần I',
      count: 3,
      questions: [
        { n: 1, answer: 'B', page: 1 },
        { n: 2, answer: 'D', page: 1, explanation: 'Vì $x^2 \\ge 0$.' },
        { n: 3, answer: 'A', page: 2, confidence: 'low', note: 'Chữ mờ' },
      ],
    },
    {
      key: 'p2',
      title: 'Phần II',
      type: 'true_false',
      count: 2,
      questions: [
        { n: 1, label: '1a', answer: true, page: 3 },
        { n: 2, label: '1b', answer: false, page: 3 },
      ],
    },
    {
      key: 'p3',
      title: 'Phần III',
      type: 'short_text',
      questions: [{ n: 1, answer: ['0,5', '0.5'], page: 4 }],
    },
  ],
  { title: 'Đề thi thử', examCode: '101', pages: 4 },
);

const codes = (issues: readonly { code: string; path: string }[]) =>
  issues.map((i) => [i.code, i.path]);

describe('đề giả, trang', () => {
  it('stem "Câu …" / "Question …" và ngược lại', () => {
    expect(answerKeyStem('12')).toBe('Câu 12');
    expect(answerKeyStem('1a', 'vi')).toBe('Câu 1a');
    expect(answerKeyStem('3', 'en')).toBe('Question 3');
    expect(labelFromStem('Câu 1a')).toBe('1a');
    expect(labelFromStem('Question 3')).toBe('3');
    expect(labelFromStem('Câu hỏi dài hơn')).toBeNull();
  });

  it('"tr. N" / "p. N" và ngược lại', () => {
    expect(pageSourceRef(3)).toBe('tr. 3');
    expect(pageSourceRef(3, 'en')).toBe('p. 3');
    expect(pageFromSourceRef('tr. 12')).toBe(12);
    expect(pageFromSourceRef('p. 7')).toBe(7);
    expect(pageFromSourceRef('trang 7')).toBeNull();
    expect(pageFromSourceRef('tr. 0')).toBeNull();
    expect(pageFromSourceRef(null)).toBeNull();
  });
});

describe('svafToSvqf', () => {
  it('dựng đề giả: stem theo nhãn, phương án theo số, khoá thứ tự, trang vào source', () => {
    const r = svafToSvqf(THPT, 0);
    expect(r.errors).toEqual([]);
    expect(r.meta).toEqual({ pages: 4, examCode: '101', answerPages: [] });
    const sections = (r.doc as { sections: { questions: Record<string, unknown>[] }[] }).sections;
    expect(sections[0]!.questions[0]).toEqual({
      n: 1,
      type: 'single',
      stem: 'Câu 1',
      options: ['A', 'B', 'C', 'D'],
      answer: 'B',
      lockOptions: true,
      source: 'tr. 1',
    });
    expect(sections[1]!.questions[0]).toMatchObject({ type: 'true_false', stem: 'Câu 1a' });
    expect(sections[1]!.questions[0]).not.toHaveProperty('options');
    expect(sections[2]!.questions[0]).toMatchObject({ type: 'short_text', stem: 'Câu 1' });
  });

  it('số phương án: câu > phần > mặc định 4', () => {
    const r = svafToSvqf(
      key([
        {
          title: 'P',
          options: 5,
          questions: [
            { n: 1, answer: 'E' },
            { n: 2, options: 2, answer: 'B' },
          ],
        },
      ]),
      0,
    );
    const qs = (r.doc as { sections: { questions: { options: string[] }[] }[] }).sections[0]!
      .questions;
    expect(qs[0]!.options).toHaveLength(5);
    expect(qs[1]!.options).toHaveLength(2);
  });

  it('dán nhầm SVQF → E_FORMAT reason quiz', () => {
    const r = svafToSvqf({ format: SVQF_FORMAT, version: 1, sections: [] }, 2);
    expect(r.doc).toBeNull();
    expect(r.errors).toEqual([
      { code: 'E_FORMAT', path: 'format', batch: 2, params: { reason: 'quiz' } },
    ]);
  });

  it('gốc không phải SVAF → E_FORMAT reason svaf (thông điệp nói đúng định dạng cần)', () => {
    const r = svafToSvqf({ format: 'khác', version: 2, sections: [] }, 0);
    expect(r.doc).toBeNull();
    expect(r.errors.length).toBeGreaterThan(0);
    for (const e of r.errors.filter((x) => x.code === 'E_FORMAT')) {
      expect(e.params?.reason).toBe('svaf');
    }
    expect(r.errors.map((e) => e.path)).toEqual(expect.arrayContaining(['format', 'version']));
    expect(issueMessage(r.errors.find((e) => e.path === 'format')!)).toContain('SVAF');
    const prompt = buildFixPrompt(r.errors, { batches: [{}] }).text;
    expect(prompt).toContain('"format" phải là "studyvault.answerkey"');
  });
});

describe('parseAnswerKey', () => {
  it('bảng đáp án hợp lệ → ImportPayload, chỉ cảnh báo câu "confidence": "low"', () => {
    const r = parseAnswerKey(THPT);
    expect(r.errors).toEqual([]);
    expect(codes(r.warnings)).toEqual([
      ['W_LOW_CONFIDENCE', 'sections[0].questions[2].confidence'],
    ]);
    expect(r.meta).toEqual({ pages: 4, examCode: '101', answerPages: [] });
    const [p1, p2, p3] = r.data!.sections;
    expect(r.data!.title).toBe('Đề thi thử');
    expect(p1!.questions.map((q) => q.answer)).toEqual(['b', 'd', 'a']);
    expect(p1!.questions.every((q) => q.lock_options)).toBe(true);
    expect(p1!.questions[2]!.flags).toContain('ai_unsure');
    expect(p1!.questions[1]!.explanation_md).toBe('Vì $x^2 \\ge 0$.');
    expect(p2!.questions.map((q) => [q.stem_md, q.type, q.answer])).toEqual([
      ['Câu 1a', 'true_false', 'a'],
      ['Câu 1b', 'true_false', 'b'],
    ]);
    expect(p3!.questions[0]!.answer).toEqual(['0,5', '0.5']);
    expect(p3!.questions[0]!.source_ref).toBe('tr. 4');
  });

  it('không cảnh báo đề / phương án trùng (đề giả giống nhau giữa các phần)', () => {
    const r = parseAnswerKey(
      key([
        { key: 'p1', title: 'A', questions: [{ n: 1, answer: 'A' }] },
        { key: 'p2', title: 'B', questions: [{ n: 1, answer: 'A' }] },
      ]),
    );
    expect(r.errors).toEqual([]);
    expect(codes(r.warnings).filter(([c]) => /DUP|PREFIX|LOCK/.test(c!))).toEqual([]);
  });

  it('gộp nhiều lô theo "key", giữ thứ tự; mã đề khác nhau giữa các lô → lỗi', () => {
    const b1 = key([{ key: 'p1', title: 'Phần I', questions: [{ n: 1, answer: 'A' }] }], {
      examCode: '101',
      answerPages: [6],
    });
    const b2 = key([{ key: 'p1', title: 'Phần I', questions: [{ n: 2, answer: 'C' }] }], {
      examCode: '101',
      answerPages: [5, 6],
    });
    const r = parseAnswerKey([b1, b2]);
    expect(r.errors).toEqual([]);
    expect(r.data!.sections).toHaveLength(1);
    expect(r.data!.sections[0]!.questions.map((q) => q.number)).toEqual([1, 2]);
    expect(r.meta.answerPages).toEqual([5, 6]);

    const bad = parseAnswerKey([b1, { ...b2, examCode: '102' }]);
    expect(bad.data).toBeNull();
    expect(bad.errors).toContainEqual({
      code: 'E_INVALID',
      path: 'examCode',
      batch: 1,
      params: { reason: 'mismatch', examCode: '102', expected: '101' },
    });
  });

  it('lỗi schema: thiếu answer, đáp án ngoài số phương án, số phương án sai, nhãn sai', () => {
    const r = parseAnswerKey(
      key([
        {
          key: 'p1',
          title: 'P',
          questions: [
            { n: 1 },
            { n: 2, answer: 'E' },
            { n: 3, options: 11, answer: 'A' },
            { n: 4, label: 'câu 4!', answer: 'A' },
          ],
        },
      ]),
    );
    expect(r.data).toBeNull();
    const paths = codes(r.errors);
    expect(paths.some(([, p]) => p!.startsWith('sections[0].questions[0]'))).toBe(true);
    expect(paths.some(([, p]) => p!.startsWith('sections[0].questions[1]'))).toBe(true);
    expect(paths).toContainEqual(['E_OPTIONS_COUNT', 'sections[0].questions[2].options']);
    expect(paths).toContainEqual(['E_INVALID', 'sections[0].questions[3].label']);
    // Câu 3 đã có lỗi số phương án: không thêm lỗi hệ quả của SVQF cho câu đó.
    expect(paths.filter(([, p]) => p!.startsWith('sections[0].questions[2]'))).toHaveLength(1);
  });

  it('giới hạn: số trang đáp án, mã đề (lỗi gốc, mỗi trường một lỗi)', () => {
    const r = parseAnswerKey(
      key([{ title: 'P', questions: [{ n: 1, answer: 'A' }] }], {
        examCode: 'x'.repeat(SVAF_LIMITS.examCode + 1),
        answerPages: Array.from({ length: SVAF_LIMITS.answerPages + 1 }, (_, i) => i + 1),
      }),
    );
    expect(r.data).toBeNull();
    expect(codes(r.errors)).toEqual([
      ['E_LIMIT', 'examCode'],
      ['E_LIMIT', 'answerPages'],
    ]);
    expect(
      codes(
        parseAnswerKey(
          key([{ title: 'P', questions: [{ n: 1, answer: 'A' }] }], { examCode: 'mã/đề' }),
        ).errors,
      ),
    ).toEqual([['E_INVALID', 'examCode']]);
  });

  it('giới hạn: trang của câu', () => {
    const r = parseAnswerKey(
      key([{ title: 'P', questions: [{ n: 1, answer: 'A', page: SVAF_LIMITS.page + 1 }] }]),
    );
    expect(codes(r.errors)).toEqual([['E_LIMIT', 'sections[0].questions[0].page']]);
  });

  it('W_KEY_COUNT, W_KEY_LABEL_DUP, W_KEY_PAGE_RANGE, W_KEY_ANSWER_PAGES', () => {
    const r = parseAnswerKey(
      key(
        [
          {
            key: 'p1',
            title: 'P',
            count: 3,
            questions: [
              { n: 1, label: '1a', answer: 'A', page: 2 },
              { n: 2, label: '1a', answer: 'B', page: 9 },
            ],
          },
        ],
        { pages: 5, answerPages: [6, 7] },
      ),
      { pdfPages: 6 },
    );
    expect(r.errors).toEqual([]);
    expect(r.warnings.map((w) => [w.code, w.path, w.params])).toEqual([
      ['W_KEY_PAGE_RANGE', 'pages', { pages: 5, actual: 6 }],
      ['W_KEY_COUNT', 'sections[0].count', { count: 2, expected: 3 }],
      ['W_KEY_LABEL_DUP', 'sections[0].questions[1].label', { label: '1a', question: 1 }],
      ['W_KEY_PAGE_RANGE', 'sections[0].questions[1].page', { page: 9, pages: 6 }],
      ['W_KEY_PAGE_RANGE', 'answerPages[1]', { page: 7, pages: 6 }],
      ['W_KEY_ANSWER_PAGES', 'answerPages', { pages: '6, 7', count: 2 }],
    ]);
  });

  it('không có pdfPages: không kiểm trang, vẫn báo trang đáp án', () => {
    const r = parseAnswerKey(
      key([{ title: 'P', questions: [{ n: 1, answer: 'A', page: 99 }] }], { answerPages: [3] }),
    );
    expect(codes(r.warnings)).toEqual([['W_KEY_ANSWER_PAGES', 'answerPages']]);
  });

  it('round trip: parseAnswerKey(payloadToSvaf(data, meta)) = data', () => {
    const first = parseAnswerKey(THPT);
    const doc = payloadToSvaf(first.data!, first.meta);
    expect(doc.format).toBe(SVAF_FORMAT);
    expect(doc.examCode).toBe('101');
    expect(doc.sections[1]!.questions[0]).toMatchObject({ label: '1a', answer: true });
    const again = parseAnswerKey(JSON.parse(JSON.stringify(doc)));
    expect(again.errors).toEqual([]);
    expect(again.data).toEqual(first.data);
    expect(again.meta).toEqual(first.meta);
    expect(payloadToSvaf(first.data!).examCode).toBeUndefined();
    expect(EMPTY_SVAF_META.answerPages).toEqual([]);
  });
});

describe('sai định dạng cả hai chiều', () => {
  it('trình nhập đề PDF nhận SVQF → E_FORMAT quiz', () => {
    const r = parseAnswerKeyInput(
      '```json\n' + JSON.stringify({ format: SVQF_FORMAT, version: 1, sections: [] }) + '\n```',
    );
    expect(r.data).toBeNull();
    expect(r.errors).toEqual([
      { code: 'E_FORMAT', path: 'format', batch: 0, params: { reason: 'quiz' } },
    ]);
  });

  it('trình nhập quiz nhận SVAF → E_FORMAT answer_key', () => {
    const r = parseQuizInput('```json\n' + JSON.stringify(THPT) + '\n```');
    expect(r.data).toBeNull();
    expect(r.errors.map((e) => [e.code, e.params?.reason])).toEqual([['E_FORMAT', 'answer_key']]);
  });
});

describe('parseAnswerKeyInput', () => {
  it('nhiều khối ```json, LaTeX một dấu \\ được sửa và báo W_LATEX_ESCAPE', () => {
    const b1 = JSON.stringify(key([{ key: 'p1', title: 'P', questions: [{ n: 1, answer: 'A' }] }]));
    const b2 = JSON.stringify(
      key([{ key: 'p1', title: 'P', questions: [{ n: 2, answer: 'B', explanation: 'XXX' }] }]),
    ).replace('XXX', '$\\frac{1}{2}$');
    const r = parseAnswerKeyInput(
      `Lô 1:\n\`\`\`json\n${b1}\n\`\`\`\nLô 2:\n\`\`\`json\n${b2}\n\`\`\``,
    );
    expect(r.source).toBe('svaf');
    expect(r.errors).toEqual([]);
    expect(r.data!.sections[0]!.questions[1]!.explanation_md).toBe('$\\frac{1}{2}$');
    expect(r.warnings.map((w) => [w.code, w.batch])).toEqual([['W_LATEX_ESCAPE', 1]]);
  });

  it('JSON hỏng → E_JSON, meta rỗng', () => {
    const r = parseAnswerKeyInput('```json\n{"format": \n```');
    expect(r.data).toBeNull();
    expect(r.errors[0]!.code).toBe('E_JSON');
    expect(r.meta).toEqual(EMPTY_SVAF_META);
  });
});

describe('removePagesFromAnswerKey', () => {
  const doc = key(
    [
      {
        key: 'p1',
        title: 'Phần I',
        questions: [
          { n: 1, answer: 'A', page: 1 },
          { n: 2, answer: 'B', page: 3 },
          { n: 3, answer: 'C', page: 5 },
          { n: 4, answer: 'D' },
        ],
      },
    ],
    { pages: 6, answerPages: [2, 6] },
  );

  it('đánh lại "tr. N" theo file mới, bỏ trang đáp án khỏi meta', () => {
    const r = parseAnswerKey(doc);
    expect(r.errors).toEqual([]);
    const out = removePagesFromAnswerKey(r.data!, r.meta, [2, 6]);
    expect(out.payload.sections[0]!.questions.map((q) => q.source_ref)).toEqual([
      'tr. 1',
      'tr. 2',
      'tr. 4',
      null,
    ]);
    expect(out.meta).toEqual({ pages: 4, examCode: null, answerPages: [] });
    // Đầu vào không đổi.
    expect(r.data!.sections[0]!.questions[1]!.source_ref).toBe('tr. 3');
  });

  it('chỉ bỏ một phần trang đáp án; câu trên trang bị bỏ mất trang; không bỏ gì → trả nguyên', () => {
    const r = parseAnswerKey(doc);
    const out = removePagesFromAnswerKey(r.data!, r.meta, [3, 3, 0]);
    expect(out.payload.sections[0]!.questions.map((q) => q.source_ref)).toEqual([
      'tr. 1',
      null,
      'tr. 4',
      null,
    ]);
    expect(out.meta).toMatchObject({ pages: 5, answerPages: [2, 5] });
    const same = removePagesFromAnswerKey(r.data!, r.meta, []);
    expect(same.payload).toBe(r.data);
    expect(same.meta).toBe(r.meta);
  });
});
