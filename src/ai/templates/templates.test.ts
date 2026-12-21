import { describe, expect, it } from 'vitest';
import {
  OPTION_LETTERS,
  SVQF_FORMAT,
  SVQF_LIMITS,
  SVQF_VERSION,
  extractJson,
  parseQuizInput,
  parseSvqf,
} from '../../formats';
import {
  SPEC_SVQF,
  QUIZ_TEMPLATES,
  SPEC_SVQF_RULES_SHORT,
  TEMPLATES,
  defaultOptions,
  fillTemplate,
  getTemplate,
  resolveOptions,
  type PromptTemplate,
  type TemplateOption,
} from './index';

const PLACEHOLDER = /\{\{|\}\}/;

/** Mọi tổ hợp đáng thử: mặc định, từng lựa chọn của mỗi `select`, biên `number`, bật/tắt `boolean`, có chữ `text`. */
function variants(t: PromptTemplate): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = [{}, defaultOptions(t.options)];
  for (const o of t.options) {
    switch (o.kind) {
      case 'select':
        for (const c of o.choices) out.push({ [o.key]: c.value });
        break;
      case 'number':
        out.push({ [o.key]: o.min }, { [o.key]: o.max }, { [o.key]: String(o.max) });
        break;
      case 'boolean':
        out.push({ [o.key]: true }, { [o.key]: false });
        break;
      case 'text':
        out.push({ [o.key]: 'chương 2, các định nghĩa' }, { [o.key]: '   ' });
        break;
    }
  }
  return out;
}

describe('đặc tả SVQF', () => {
  it('ghi đúng format / version / loại câu / giới hạn của parser', () => {
    expect(SPEC_SVQF).toContain(`"format": "${SVQF_FORMAT}"`);
    expect(SPEC_SVQF).toContain(`"version": ${SVQF_VERSION}`);
    expect(SPEC_SVQF).toContain(`SVQF) v${SVQF_VERSION}`);
    for (const type of ['single', 'multiple', 'true_false', 'short_text']) {
      expect(SPEC_SVQF).toContain(`"${type}"`);
      expect(SPEC_SVQF_RULES_SHORT).toContain(`"${type}"`);
    }
    expect(SPEC_SVQF).toContain(
      `từ ${SVQF_LIMITS.minOptions} đến ${SVQF_LIMITS.maxOptions} phương án`,
    );
    expect(SPEC_SVQF).toContain(OPTION_LETTERS[SVQF_LIMITS.maxOptions - 1]);
    expect(SPEC_SVQF).toContain(`"stem" ${SVQF_LIMITS.stem} ký tự`);
    expect(SPEC_SVQF).toContain(`tối đa ${SVQF_LIMITS.sectionKey} ký tự`);
    expect(SPEC_SVQF).toContain(`tối đa ${SVQF_LIMITS.shortTextAnswers} đáp án chấp nhận`);
    expect(SPEC_SVQF).toContain(`mỗi đáp án ${SVQF_LIMITS.shortTextAnswer} ký tự`);
    expect(SPEC_SVQF).toContain(`"title" của bộ câu hỏi ${SVQF_LIMITS.quizTitle} ký tự`);
    expect(SPEC_SVQF).toContain(`"title" của phần ${SVQF_LIMITS.sectionTitle}`);
    expect(SPEC_SVQF).toContain(`"description" của phần ${SVQF_LIMITS.sectionDescription}`);
    expect(SPEC_SVQF).toContain(
      `tối đa ${SVQF_LIMITS.sections} phần và ${SVQF_LIMITS.questionsPerImport} câu`,
    );
    expect(SPEC_SVQF).toContain('mỗi lô tối đa {{batchSize}} câu');
    // Lý do "không chắc" không được trùng với tình huống chung của mẫu giải đề / soạn câu hỏi.
    expect(SPEC_SVQF).not.toContain('tài liệu không có đáp án');
  });

  it('chỉ còn hai chỗ trống {{language}} và {{batchSize}}; bản rút gọn không có chỗ trống', () => {
    expect([...new Set([...SPEC_SVQF.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]))].sort()).toEqual(
      ['batchSize', 'language'],
    );
    expect(SPEC_SVQF_RULES_SHORT).not.toMatch(PLACEHOLDER);
  });

  it('khung JSON trong đặc tả, điền giá trị mẫu, là SVQF hợp lệ', () => {
    // Bản dựng tay theo đúng khung của đặc tả (mọi trường), để parser xác nhận tên trường.
    const doc = {
      format: SVQF_FORMAT,
      version: SVQF_VERSION,
      title: 'T',
      language: 'vi',
      sections: [
        {
          key: 'p1',
          title: 'P',
          description: 'D',
          questions: [
            {
              n: 1,
              type: 'single',
              stem: 'S',
              options: ['x', 'y'],
              answer: 'B',
              explanation: 'E',
              lockOptions: true,
              tags: ['t'],
              difficulty: 2,
              source: 'tr. 12',
              confidence: 'low',
              note: 'N',
            },
          ],
        },
      ],
    };
    const keys = (o: object) => Object.keys(o).map((k) => `"${k}"`);
    for (const k of [
      ...keys(doc),
      ...keys(doc.sections[0]!),
      ...keys(doc.sections[0]!.questions[0]!),
    ]) {
      expect(SPEC_SVQF).toContain(k);
    }
    expect(parseSvqf(doc).errors).toEqual([]);
  });
});

describe('tuỳ chọn mẫu', () => {
  const opts: TemplateOption[] = [
    { key: 'n', kind: 'number', label: 'N', default: 5, min: 1, max: 10 },
    {
      key: 's',
      kind: 'select',
      label: 'S',
      default: 'a',
      choices: [
        { value: 'a', label: 'A', text: 'chữ a' },
        { value: 'b', label: 'B', text: 'chữ b' },
      ],
    },
    { key: 'b', kind: 'boolean', label: 'B', default: true },
    { key: 't', kind: 'text', label: 'T', default: '', maxLength: 5 },
  ];

  it('giá trị hợp lệ giữ nguyên; số dạng chuỗi được đổi', () => {
    expect(resolveOptions(opts, { n: '7', s: 'b', b: false, t: ' ab ' })).toEqual({
      n: 7,
      s: 'b',
      b: false,
      t: 'ab',
    });
  });

  it('thiếu / sai kiểu / ngoài phạm vi → mặc định; chữ quá dài bị cắt; khoá lạ bị bỏ', () => {
    expect(resolveOptions(opts, { n: 99, s: 'zzz', b: 'yes', t: 'abcdefgh', extra: 1 })).toEqual({
      n: 5,
      s: 'a',
      b: true,
      t: 'abcde',
    });
    expect(resolveOptions(opts, { n: 2.5 })).toEqual(defaultOptions(opts));
    // Không ép kiểu lạ thành số: true → 1, [5] → 5, '' → 0, 'abc' → NaN đều về mặc định.
    for (const n of [true, false, [5], '', '  ', 'abc', null, {}]) {
      expect(resolveOptions(opts, { n }).n).toBe(5);
    }
    expect(resolveOptions(opts, { n: ' 3 ' }).n).toBe(3);
  });

  it('fillTemplate thay một lượt, không quét lại giá trị đã chèn; thiếu biến thì ném lỗi', () => {
    expect(fillTemplate('{{a}}-{{b}}', { a: '{{b}}', b: 2 })).toBe('{{b}}-2');
    expect(() => fillTemplate('{{a}} {{c}}', { a: 1 })).toThrow(/c/);
  });
});

describe('mẫu prompt', () => {
  it('danh mục có đủ mẫu quiz, id không trùng, getTemplate tra được', () => {
    expect(QUIZ_TEMPLATES.map((t) => t.id)).toEqual([
      'quiz-extract',
      'quiz-generate',
      'quiz-solve',
    ]);
    for (const t of TEMPLATES) expect(getTemplate(t.id)).toBe(t);
    expect(getTemplate('khong-co')).toBeUndefined();
  });

  describe.each(QUIZ_TEMPLATES.map((t) => [t.id, t] as const))('%s', (_, t) => {
    it('khai báo hợp lệ', () => {
      expect(t.version).toBeGreaterThanOrEqual(1);
      expect(t.output).toBe('svqf');
      expect(t.outputVersion).toBe(SVQF_VERSION);
      expect(t.title && t.description && t.attachHint).toBeTruthy();
      const keys = t.options.map((o) => o.key);
      expect(new Set(keys).size).toBe(keys.length);
      // Mặc định phải là giá trị hợp lệ của chính tuỳ chọn đó.
      expect(resolveOptions(t.options, defaultOptions(t.options))).toEqual(
        defaultOptions(t.options),
      );
      const badDefaults = t.options.filter(
        (o) =>
          (o.kind === 'select' && !o.choices.some((c) => c.value === o.default)) ||
          (o.kind === 'number' && (o.default < o.min || o.default > o.max)),
      );
      expect(badDefaults).toEqual([]);
    });

    it('render() không còn {{…}} với tuỳ chọn mặc định và các tuỳ chọn khác', () => {
      for (const v of variants(t)) {
        const prompt = t.render(v);
        expect({ options: v, leftover: prompt.match(PLACEHOLDER) }).toEqual({
          options: v,
          leftover: null,
        });
        expect(prompt).toContain(`"format": "${SVQF_FORMAT}"`);
      }
      expect(t.render()).toBe(t.render(defaultOptions(t.options)));
    });

    it('tuỳ chọn được điền vào prompt', () => {
      expect(t.render({ language: 'en' })).toContain('"language": "en"');
      expect(t.render({ batchSize: 30 })).toContain('dài hơn 30 câu');
      for (const o of t.options) {
        if (o.kind !== 'select' || o.key === 'language') continue;
        for (const c of o.choices) expect(t.render({ [o.key]: c.value })).toContain(c.text);
      }
    });

    it('ví dụ đầu ra qua parser không lỗi', () => {
      const extracted = extractJson(t.example);
      expect(extracted.errors).toEqual([]);
      expect(extracted.batches).toHaveLength(1);
      const r = parseSvqf(extracted.batches);
      expect(r.errors).toEqual([]);
      expect(r.data?.sections[0]?.questions.length).toBeGreaterThan(0);
      expect(parseQuizInput(t.example).errors).toEqual([]);
      // Ví dụ phải là mẫu tốt: không có cảnh báo nào ngoài câu được đánh dấu "không chắc".
      expect(r.warnings.filter((w) => w.code !== 'W_LOW_CONFIDENCE')).toEqual([]);
      expect(t.example.trimEnd()).toMatch(/HẾT$/);
    });

    it('nội dung prompt mặc định (snapshot: prompt đổi thì phải tăng version mẫu)', () => {
      expect({ version: t.version, prompt: t.render() }).toMatchSnapshot();
    });
  });

  it('quiz-generate: chủ đề rỗng → hỏi đều toàn bộ tài liệu; tắt giải thích', () => {
    const t = getTemplate('quiz-generate')!;
    expect(t.render({ focus: '  ' })).toContain('Tập trung: toàn bộ nội dung tài liệu');
    expect(t.render({ focus: 'chương 2' })).toContain('Tập trung: chương 2.');
    expect(t.render({ count: 25 })).toContain('Soạn 25 câu hỏi');
    expect(t.render({ withExplanation: false })).toContain('không cần "explanation"');
    expect(t.render({ count: true })).toContain('Soạn 40 câu hỏi');
  });

  it('quiz-generate: ngôn ngữ đổi cả nội dung câu hỏi, không chỉ trường "language"', () => {
    const t = getTemplate('quiz-generate')!;
    const en = t.render({ language: 'en' });
    expect(en).toContain('Viết đề, phương án và giải thích bằng tiếng Anh');
    expect(en).toContain('"language": "en"');
    expect(t.render()).toContain('Viết đề, phương án và giải thích bằng tiếng Việt');
  });

  it('quiz-extract: gộp phần / chia theo chương thì đánh lại "n" khi số câu lặp lại', () => {
    const t = getTemplate('quiz-extract')!;
    for (const sectionRule of ['single', 'chapter']) {
      const prompt = t.render({ sectionRule });
      expect(prompt).toContain('đánh lại "n" liên tục từ 1');
      expect(prompt).toContain('ghi số gốc vào "source"');
    }
    expect(t.render({ sectionRule: 'keep' })).not.toContain('đánh lại "n"');
  });

  it('quiz-generate: lựa chọn "short_text" (P6-11) ghi đúng loại câu, ví dụ có câu short_text', () => {
    const t = getTemplate('quiz-generate')!;
    const prompt = t.render({ types: 'short_text' });
    expect(prompt).toContain('khoảng 20% "short_text"');
    expect(prompt).toContain('"answer" là mảng mọi cách viết đúng');
    const r = parseSvqf(extractJson(t.example).batches);
    const short = r.data?.sections[0]?.questions.filter((q) => q.type === 'short_text') ?? [];
    expect(short).toHaveLength(1);
    expect(short[0]?.answer).toEqual(['nhị phân', 'hệ nhị phân', 'cơ số 2']);
    expect(t.version).toBe(5);
  });
});

describe('thân mẫu + vars (P6-08: admin ghi đè thân mẫu)', () => {
  const ALL = [...TEMPLATES];

  it.each(ALL.map((t) => [t.id, t] as const))('%s: render = fillTemplate(body, vars)', (_, t) => {
    // Mọi chỗ trống của BODY có giá trị, và vars không thừa khoá.
    const inBody = [...new Set([...t.body.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]))].sort();
    expect(Object.keys(t.vars()).sort()).toEqual(inBody);
    expect(t.render()).toBe(fillTemplate(t.body, t.vars()));
    for (const v of variants(t)) expect(t.render(v)).toBe(fillTemplate(t.body, t.vars(v)));
  });

  it.each(ALL.map((t) => [t.id, t] as const))('%s: render(opts, body) dùng thân khác', (_, t) => {
    const keys = Object.keys(t.vars());
    const body = `MẪU RIÊNG\n${keys.map((k) => `{{${k}}}`).join('\n')}`;
    const out = t.render({}, body);
    expect(out.startsWith('MẪU RIÊNG\n')).toBe(true);
    expect(out).not.toMatch(PLACEHOLDER);
    expect(() => t.render({}, '{{khongCo}}')).toThrow(/khongCo/);
  });
});
