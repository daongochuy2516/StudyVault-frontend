import { describe, expect, it } from 'vitest';
import { analyzeBatches, isAutoFixable, isInformational, similarTitles } from './analyze';
import type { PastedBatch, QuestionOverride } from './draft';
import {
  autoFixChanges,
  autoFixCount,
  duplicateNumberCount,
  fixPromptParts,
  toPreviewQuiz,
} from './editing';

const FENCE = '```';

type Q = Record<string, unknown>;

function doc(sections: { key: string; title?: string; questions: Q[] }[]) {
  return {
    format: 'studyvault.quiz',
    version: 1,
    title: 'Bộ đề',
    sections: sections.map((s) => ({ title: `Phần ${s.key}`, ...s })),
  };
}

const block = (d: unknown) => `${FENCE}json\n${JSON.stringify(d, null, 2)}\n${FENCE}`;

function q(n: number, extra: Q = {}): Q {
  return { n, stem: `Câu số ${n}`, options: ['Một', 'Hai', 'Ba'], answer: 'A', ...extra };
}

let seq = 0;
function batch(text: string): PastedBatch {
  seq += 1;
  return { id: `b${seq}`, text, seq };
}

describe('analyzeBatches: gộp lô', () => {
  it('nối lô sau vào phần cùng key; câu cùng key + n của lô trước bị THAY tại chỗ', () => {
    const b1 = batch(block(doc([{ key: 'p1', questions: [q(1), q(2), q(3)] }])));
    const b2 = batch(
      `Còn tiếp\n${block(doc([{ key: 'p1', questions: [q(2, { stem: 'Câu 2 đã sửa' }), q(4)] }]))}`,
    );
    const a = analyzeBatches([b1, b2], []);
    expect(a.errors).toEqual([]);
    const stems = a.payload?.sections[0]?.questions.map((x) => x.stem_md);
    expect(stems).toEqual(['Câu số 1', 'Câu 2 đã sửa', 'Câu số 3', 'Câu số 4']);
    expect(a.batches[1]).toMatchObject({ added: 1, replaced: 1, errors: 0, blocks: 1 });
    expect(a.questionCount).toBe(4);
    expect(a.title).toBe('Bộ đề');
  });

  it('trong cùng một lần dán, câu trùng số được giữ cả hai (cảnh báo W_NUMBER_GAP)', () => {
    const b1 = batch(block(doc([{ key: 'p1', questions: [q(1), q(1, { stem: 'Khác' })] }])));
    const a = analyzeBatches([b1], []);
    expect(a.questionCount).toBe(2);
    expect(
      a.warnings.some((w) => w.code === 'W_NUMBER_GAP' && w.params?.reason === 'duplicate'),
    ).toBe(true);
  });

  it('cùng key nhưng tiêu đề khác hẳn (chat khác dùng lại "p1"): tách phần, không thay câu', () => {
    const b1 = batch(
      block(
        doc([{ key: 'p1', title: 'PHẦN 1 – Bài tập hỏi đáp Phần 1', questions: [q(1), q(2)] }]),
      ),
    );
    const b2 = batch(block(doc([{ key: 'p1', title: 'S200', questions: [q(1), q(2), q(3)] }])));
    const a = analyzeBatches([b1, b2], []);
    expect(a.questionCount).toBe(5);
    expect(a.payload?.sections.map((s) => [s.key, s.questions.length])).toEqual([
      ['p1', 2],
      ['s200', 3],
    ]);
    expect(a.batches[1]).toMatchObject({ added: 3, replaced: 0 });
    expect(a.batches[1]?.keyConflicts).toEqual([
      {
        key: 'p1',
        newKey: 's200',
        title: 'S200',
        existingTitle: 'PHẦN 1 – Bài tập hỏi đáp Phần 1',
      },
    ]);
  });

  it('cùng key, tiêu đề viết lại gọn hơn giữa các lô: vẫn là một phần', () => {
    const b1 = batch(
      block(doc([{ key: 'p1', title: 'PHẦN 1 – Bài tập hỏi đáp Phần 1', questions: [q(1)] }])),
    );
    const b2 = batch(block(doc([{ key: 'p1', title: 'Phần 1', questions: [q(2)] }])));
    const a = analyzeBatches([b1, b2], []);
    expect(a.payload?.sections.map((s) => [s.key, s.questions.length])).toEqual([['p1', 2]]);
    expect(a.batches[1]?.keyConflicts).toEqual([]);
  });

  it('phần khác key thì thành phần mới, giữ thứ tự xuất hiện', () => {
    const b1 = batch(block(doc([{ key: 'p1', questions: [q(1)] }])));
    const b2 = batch(block(doc([{ key: 'p2', questions: [q(1)] }])));
    const a = analyzeBatches([b1, b2], []);
    expect(a.payload?.sections.map((s) => s.key)).toEqual(['p1', 'p2']);
    expect(a.batches[1]).toMatchObject({ added: 1, replaced: 0 });
  });

  it('câu lỗi tách thành dòng lỗi, các câu khác của khối vẫn dùng được', () => {
    const b1 = batch(block(doc([{ key: 'p1', questions: [q(1), q(2, { answer: 'E' }), q(3)] }])));
    const a = analyzeBatches([b1], []);
    expect(a.payload?.sections[0]?.questions.map((x) => x.number)).toEqual([1, 3]);
    expect(a.errorRows).toHaveLength(1);
    expect(a.errorRows[0]).toMatchObject({
      scope: 'question',
      n: 2,
      sectionKey: 'p1',
      stem: 'Câu số 2',
    });
    expect(a.errorRows[0]?.issues[0]?.code).toBe('E_ANSWER_RANGE');
    // `batch` của lỗi trỏ vào danh sách khối toàn cục (cho prompt sửa lỗi).
    expect(a.errorRows[0]?.issues[0]?.batch).toBe(0);
    expect(a.batches[0]?.errors).toBe(1);
  });

  it('khối JSON hỏng / không có JSON thành dòng lỗi của cả khối', () => {
    const a = analyzeBatches(
      [batch('Xin chào, tôi chưa đọc được file.'), batch(`${FENCE}json\n{ "format": \n${FENCE}`)],
      [],
    );
    expect(a.payload).toBeNull();
    expect(a.errorRows.map((r) => r.scope)).toEqual(['block', 'block']);
    expect(a.errors.every((e) => e.code === 'E_JSON')).toBe(true);
  });

  it('cảnh báo trùng đề với quiz đích và gắn cờ duplicate', () => {
    const b1 = batch(block(doc([{ key: 'p1', questions: [q(1), q(2)] }])));
    const a = analyzeBatches([b1], [], { existingStems: ['câu SỐ 2'] });
    const row = a.rows.find((r) => r.question.number === 2);
    expect(row?.status).toBe('warning');
    expect(row?.issues[0]).toMatchObject({ code: 'W_DUP_STEM', params: { existing: true } });
    expect(row?.question.flags).toContain('duplicate');
    expect(a.rows.find((r) => r.question.number === 1)?.status).toBe('ok');
  });
});

describe('analyzeBatches: dán kết quả prompt sửa lỗi thay câu lỗi', () => {
  it('câu lỗi của lô trước được câu hợp lệ cùng key + n thay đúng chỗ, dòng lỗi biến mất', () => {
    const b1 = batch(block(doc([{ key: 'p1', questions: [q(1), q(2, { answer: 'E' }), q(3)] }])));
    const before = analyzeBatches([b1], []);
    expect(before.errorRows.map((r) => r.qid)).toEqual([`err|${b1.id}|0|0|1`]);
    const b2 = batch(block(doc([{ key: 'p1', questions: [q(2, { stem: 'Câu 2 đã sửa' })] }])));
    const a = analyzeBatches([b1, b2], []);
    expect(a.errors).toEqual([]);
    expect(a.errorRows).toEqual([]);
    expect(a.payload?.sections[0]?.questions.map((x) => x.stem_md)).toEqual([
      'Câu số 1',
      'Câu 2 đã sửa',
      'Câu số 3',
    ]);
    expect(a.batches[1]).toMatchObject({ added: 0, replaced: 1, errors: 0 });
    expect(a.batches[0]?.errors).toBe(0);
  });

  it('lần sửa vẫn hỏng: chỉ còn lỗi của lô mới, không trùng hai dòng lỗi', () => {
    const b1 = batch(block(doc([{ key: 'p1', questions: [q(1), q(2, { answer: 'E' })] }])));
    const b2 = batch(block(doc([{ key: 'p1', questions: [q(2, { answer: 'F' })] }])));
    const a = analyzeBatches([b1, b2], []);
    expect(a.errorRows.map((r) => r.batchId)).toEqual([b2.id]);
    expect(a.errorRows[0]).toMatchObject({ sectionKey: 'p1', n: 2 });
    const b3 = batch(block(doc([{ key: 'p1', questions: [q(2)] }])));
    const fixed = analyzeBatches([b1, b2, b3], []);
    expect(fixed.errorRows).toEqual([]);
    expect(fixed.questionCount).toBe(2);
  });

  it('phần hỏng cả phần: lô sau gửi lại phần cùng key thì hết lỗi', () => {
    const broken = {
      format: 'studyvault.quiz',
      version: 1,
      sections: [{ key: 'p1', title: '', questions: [q(1)] }],
    };
    const b1 = batch(block(broken));
    expect(analyzeBatches([b1], []).errorRows[0]?.scope).toBe('section');
    const b2 = batch(block(doc([{ key: 'p1', questions: [q(1)] }])));
    const a = analyzeBatches([b1, b2], []);
    expect(a.errorRows).toEqual([]);
    expect(a.questionCount).toBe(1);
  });
});

describe('analyzeBatches: khoá phần như parseSvqf', () => {
  it('phần chưa ghi key nhận key của lô sau cùng tiêu đề', () => {
    const b1 = batch(
      block({ ...doc([]), sections: [{ title: 'Chương 1', questions: [q(1), q(2)] }] }),
    );
    const b2 = batch(block(doc([{ key: 'p1', title: 'Chương 1', questions: [q(3)] }])));
    const a = analyzeBatches([b1, b2], []);
    expect(a.payload?.sections.map((s) => s.key)).toEqual(['p1']);
    expect(a.questionCount).toBe(3);
  });

  it('tiêu đề không ra slug (chữ Hán…) thì mỗi phần một key riêng, không gộp nhầm', () => {
    const b1 = batch(
      block({
        ...doc([]),
        sections: [
          { title: '第一章', questions: [q(1)] },
          { title: '第二章', questions: [q(1)] },
        ],
      }),
    );
    const a = analyzeBatches([b1], []);
    expect(a.payload?.sections.map((s) => s.key)).toEqual(['s1', 's2']);
    expect(a.warnings.filter((w) => w.code === 'W_NUMBER_GAP')).toEqual([]);
  });

  it('dòng lỗi câu mang key thật của phần đã gộp', () => {
    const b1 = batch(
      block({
        ...doc([]),
        sections: [
          { title: '第一章', questions: [q(1)] },
          { title: '第二章', questions: [q(1, { answer: 'E' })] },
        ],
      }),
    );
    const a = analyzeBatches([b1], []);
    expect(a.errorRows[0]?.sectionKey).toBe('s2');
  });
});

describe('analyzeBatches: chỉnh sửa tại chỗ', () => {
  const b1: PastedBatch = {
    id: 'b1',
    seq: 1,
    text: block(doc([{ key: 'p1', questions: [q(1), q(2)] }])),
  };

  it('áp chỉnh sửa theo qid (key|n|thứ tự), xoá câu bằng question: null', () => {
    const base = analyzeBatches([b1], []);
    const row = base.rows[0]!;
    expect(row.qid).toBe('p1|1|0');
    const overrides: QuestionOverride[] = [
      { qid: 'p1|1|0', question: { ...row.question, stem_md: 'Đề mới' }, seq: 2 },
      { qid: 'p1|2|0', question: null, seq: 2 },
    ];
    const a = analyzeBatches([b1], overrides);
    expect(a.rows).toHaveLength(1);
    expect(a.rows[0]).toMatchObject({ edited: true, question: { stem_md: 'Đề mới' } });
  });

  it('lô dán SAU lần sửa thay đúng câu đó thì bản dán mới thắng', () => {
    const row = analyzeBatches([b1], []).rows[0]!;
    const override: QuestionOverride = {
      qid: 'p1|1|0',
      question: { ...row.question, stem_md: 'Sửa tay' },
      seq: 2,
    };
    const b3: PastedBatch = {
      id: 'b3',
      seq: 3,
      text: block(doc([{ key: 'p1', questions: [q(1, { stem: 'Claude sửa' })] }])),
    };
    const a = analyzeBatches([b1, b3], [override]);
    expect(a.rows[0]?.question.stem_md).toBe('Claude sửa');
    expect(a.rows[0]?.edited).toBe(false);
  });

  it('sửa câu lỗi trong trình soạn đưa câu đó trở lại bản nhập đúng chỗ', () => {
    const bad: PastedBatch = {
      id: 'b9',
      seq: 1,
      text: block(doc([{ key: 'p1', questions: [q(1), q(2, { options: ['Chỉ một'] }), q(3)] }])),
    };
    const err = analyzeBatches([bad], []).errorRows[0]!;
    expect(err.qid).toBe('err|b9|0|0|1');
    const fixed = {
      ...analyzeBatches([b1], []).rows[0]!.question,
      number: 2,
      stem_md: 'Câu 2 đã sửa',
    };
    const a = analyzeBatches([bad], [{ qid: err.qid, question: fixed, seq: 2 }]);
    expect(a.errorRows).toEqual([]);
    expect(a.payload?.sections[0]?.questions.map((x) => x.stem_md)).toEqual([
      'Câu số 1',
      'Câu 2 đã sửa',
      'Câu số 3',
    ]);
  });
});

describe('sửa tự động, prompt sửa lỗi, xem trước', () => {
  it('Sửa tự động bỏ tiền tố và bật khoá thứ tự, trả chỉnh sửa theo qid', () => {
    const b = batch(
      block(
        doc([
          {
            key: 'p1',
            questions: [
              q(1, { options: ['A. Một', 'B. Hai', 'C. Ba'] }),
              q(2, { options: ['Một', 'Hai', 'Tất cả đều đúng'] }),
              q(3),
            ],
          },
        ]),
      ),
    );
    const a = analyzeBatches([b], []);
    const changes = autoFixChanges(a);
    expect(changes.map((c) => c.qid)).toEqual(['p1|1|0', 'p1|2|0']);
    expect(changes[0]?.question.options.map((o) => o.md)).toEqual(['Một', 'Hai', 'Ba']);
    expect(changes[1]?.question.lock_options).toBe(true);
    const after = analyzeBatches(
      [b],
      changes.map((c) => ({ ...c, seq: 99 })),
    );
    expect(
      after.warnings.filter((w) => w.code === 'W_PREFIX' || w.code === 'W_LOCK_SUGGEST'),
    ).toEqual([]);
  });

  it('prompt sửa lỗi gọi câu bằng key + n; quá 50 lỗi thì chia nhiều prompt', () => {
    const questions = Array.from({ length: 60 }, (_, i) => q(i + 1, { answer: 'Z' }));
    const a = analyzeBatches([batch(block(doc([{ key: 'p1', questions }])))], []);
    const parts = fixPromptParts(a, false);
    expect(parts).toHaveLength(2);
    expect(parts[0]?.text).toContain('Phần "p1"');
    expect(parts[0]?.text).toContain('Câu 1:');
    expect(parts[0]?.text).toContain('sẽ gửi sau');
    expect(parts[1]?.remaining).toEqual([]);
  });

  it('xem trước: QuizData chỉ có chế độ luyện tập, câu chưa có số được đánh tiếp', () => {
    const a = analyzeBatches(
      [
        batch(
          block(
            doc([
              {
                key: 'p1',
                questions: [q(4), { stem: 'Không số', answer: true, type: 'true_false' }],
              },
            ]),
          ),
        ),
      ],
      [],
    );
    const quiz = toPreviewQuiz(a.payload!);
    expect(quiz.settings.modes).toEqual(['practice']);
    expect(quiz.questions.map((x) => x.number)).toEqual([4, 5]);
    expect(quiz.questions[1]?.section_id).toBe(quiz.sections[0]?.id);
  });
});

describe('similarTitles', () => {
  it.each([
    ['PHẦN 1 – Bài tập hỏi đáp Phần 1', 'Phần 1', true],
    ['Phần 2 - Bài tập', 'PHẦN 2 – Bài tập hỏi đáp Phần 2', true],
    ['Phần 1', 'Phần 2', false],
    ['S200', 'PHẦN 1 – Bài tập hỏi đáp Phần 1', false],
    ['Chương 3: Phép biện chứng', 'Chuong 3 phep bien chung duy vat', true],
  ])('%s ~ %s → %s', (a, b, same) => {
    expect(similarTitles(a, b)).toBe(same);
  });
});

function keyDoc(sections: Q[], extra: Q = {}) {
  return { format: 'studyvault.answerkey', version: 1, language: 'vi', ...extra, sections };
}

describe('analyzeBatches: bảng đáp án SVAF (format svaf)', () => {
  it('dựng đề giả, gộp lô theo key, meta + cảnh báo riêng của bảng đáp án', () => {
    const b1 = batch(
      block(
        keyDoc(
          [{ key: 'p1', title: 'Phần I', count: 3, questions: [{ n: 1, answer: 'B', page: 1 }] }],
          { examCode: '101', pages: 3, answerPages: [3] },
        ),
      ),
    );
    const b2 = batch(
      block(
        keyDoc([{ key: 'p1', title: 'Phần I', questions: [{ n: 2, answer: 'C', page: 5 }] }], {
          examCode: '101',
        }),
      ),
    );
    const a = analyzeBatches([b1, b2], [], { format: 'svaf', pdfPages: 3 });
    expect(a.format).toBe('svaf');
    expect(a.errors).toEqual([]);
    expect(a.meta).toEqual({ pages: 3, examCode: '101', answerPages: [3] });
    const qs = a.payload!.sections[0]!.questions;
    expect(qs.map((x) => [x.stem_md, x.answer, x.source_ref, x.lock_options])).toEqual([
      ['Câu 1', 'b', 'tr. 1', true],
      ['Câu 2', 'c', 'tr. 5', true],
    ]);
    expect(a.warnings.map((w) => [w.code, w.path])).toEqual(
      expect.arrayContaining([
        ['W_KEY_COUNT', 'sections[0].count'],
        ['W_KEY_PAGE_RANGE', 'sections[0].questions[1].page'],
        ['W_KEY_ANSWER_PAGES', 'answerPages'],
      ]),
    );
    // Không có cảnh báo của đề / phương án (đề giả).
    expect(a.warnings.some((w) => /DUP|PREFIX|LOCK/.test(w.code))).toBe(false);
  });

  it('số câu trùng: không "Sửa tự động" (đáp án sẽ lệch câu), vẫn chặn Lưu, gửi vào prompt sửa lỗi', () => {
    const b = batch(
      block(
        keyDoc([
          {
            key: 'p1',
            title: 'Phần I',
            count: 3,
            questions: [
              { n: 1, answer: 'A' },
              { n: 2, answer: 'B' },
              { n: 2, answer: 'C', explanation: 'Vì \\(x\\)' },
            ],
          },
        ]),
      ),
    );
    const a = analyzeBatches([b], [], { format: 'svaf' });
    expect(a.errors).toEqual([]);
    const dup = a.warnings.find((w) => w.code === 'W_NUMBER_GAP');
    expect(dup?.params?.reason).toBe('duplicate');
    expect(isAutoFixable(dup!, 'svaf')).toBe(false);
    expect(isAutoFixable(dup!)).toBe(true);
    expect(duplicateNumberCount(a)).toBe(1);
    expect(autoFixCount(a)).toBe(1); // chỉ W_MATH_DELIM của lời giải
    const changes = autoFixChanges(a);
    expect(changes.map((c) => [c.question.number, c.question.explanation_md])).toEqual([
      [2, 'Vì $x$'],
    ]);
    const prompt = fixPromptParts(a, true)
      .map((p) => p.text)
      .join('\n');
    expect(prompt).toContain('"n" = 2 bị trùng trong phần');
  });

  it('W_KEY_ANSWER_PAGES chỉ để báo: không gửi vào prompt sửa lỗi', () => {
    const b = batch(
      block(
        keyDoc([{ key: 'p1', title: 'Phần I', questions: [{ n: 1, answer: 'A' }] }], {
          answerPages: [4],
        }),
      ),
    );
    const a = analyzeBatches([b], [], { format: 'svaf' });
    const w = a.warnings.find((x) => x.code === 'W_KEY_ANSWER_PAGES');
    expect(w && isInformational(w)).toBe(true);
    expect(fixPromptParts(a, true)).toEqual([]);
  });

  it('mã đề khác giữa các lô → lỗi E_INVALID', () => {
    const b1 = batch(
      block(
        keyDoc([{ key: 'p1', title: 'P', questions: [{ n: 1, answer: 'A' }] }], {
          examCode: '101',
        }),
      ),
    );
    const b2 = batch(
      block(
        keyDoc([{ key: 'p1', title: 'P', questions: [{ n: 2, answer: 'A' }] }], {
          examCode: '102',
        }),
      ),
    );
    const a = analyzeBatches([b1, b2], [], { format: 'svaf' });
    expect(a.errors.map((e) => [e.code, e.path, e.params?.reason])).toContainEqual([
      'E_INVALID',
      'examCode',
      'mismatch',
    ]);
  });

  it('câu lỗi SVAF tách dòng lỗi, không kèm lỗi hệ quả của đề giả', () => {
    const b = batch(
      block(
        keyDoc([
          {
            key: 'p1',
            title: 'P',
            questions: [
              { n: 1, answer: 'A' },
              { n: 2, options: 12, answer: 'A' },
            ],
          },
        ]),
      ),
    );
    const a = analyzeBatches([b], [], { format: 'svaf' });
    expect(a.payload!.sections[0]!.questions).toHaveLength(1);
    expect(a.errors.map((e) => [e.code, e.path])).toEqual([
      ['E_OPTIONS_COUNT', 'sections[0].questions[1].options'],
    ]);
  });

  it('dán nhầm định dạng: SVAF vào trình nhập quiz, SVQF vào trình nhập đề PDF', () => {
    const key = batch(
      block(keyDoc([{ key: 'p1', title: 'P', questions: [{ n: 1, answer: 'A' }] }])),
    );
    expect(analyzeBatches([key], []).errors.map((e) => e.params?.reason)).toEqual(['answer_key']);
    const quiz = batch(block(doc([{ key: 'p1', questions: [q(1)] }])));
    expect(
      analyzeBatches([quiz], [], { format: 'svaf' }).errors.map((e) => e.params?.reason),
    ).toEqual(['quiz']);
  });
});

describe('analyzeBatches: LaTeX một dấu \\, cảnh báo mới', () => {
  it('sửa trước khi parse, W_LATEX_ESCAPE trỏ đúng khối (đếm mọi lô)', () => {
    const b1 = batch(block(doc([{ key: 'p1', questions: [q(1)] }])));
    const b2 = batch(
      block(doc([{ key: 'p1', questions: [q(2, { stem: 'XXX' })] }])).replace(
        'XXX',
        '$\\frac{1}{2}$',
      ),
    );
    const a = analyzeBatches([b1, b2], []);
    expect(a.errors).toEqual([]);
    expect(a.payload!.sections[0]!.questions[1]!.stem_md).toBe('$\\frac{1}{2}$');
    const w = a.warnings.filter((x) => x.code === 'W_LATEX_ESCAPE');
    expect(w.map((x) => x.batch)).toEqual([1]);
    expect(isInformational(w[0]!)).toBe(true);
    expect(isAutoFixable(w[0]!)).toBe(false);
  });

  it('W_MATH_DELIM, W_AI_ARTIFACT, W_NUMERIC_VARIANT sửa tự động được', () => {
    for (const code of ['W_MATH_DELIM', 'W_AI_ARTIFACT', 'W_NUMERIC_VARIANT'] as const) {
      expect(isAutoFixable({ code, path: '', batch: null })).toBe(true);
    }
    for (const code of ['W_ASSET_NAME', 'W_KEY_COUNT', 'W_SHARED_EXPLANATION_ASSET'] as const) {
      expect(isAutoFixable({ code, path: '', batch: null })).toBe(false);
    }
  });

  it('quiz kín: ảnh dùng chung chỉ trong lời giải → W_SHARED_EXPLANATION_ASSET', () => {
    const b = batch(
      block(doc([{ key: 'p1', questions: [q(1, { explanation: '![g](asset:chung.png)' })] }])),
    );
    const on = analyzeBatches([b], [], { secretQuiz: true, sharedAssets: ['chung.png'] });
    expect(on.warnings.map((w) => w.code)).toContain('W_SHARED_EXPLANATION_ASSET');
    const off = analyzeBatches([b], [], { sharedAssets: ['chung.png'] });
    expect(off.warnings.map((w) => w.code)).not.toContain('W_SHARED_EXPLANATION_ASSET');
  });
});
