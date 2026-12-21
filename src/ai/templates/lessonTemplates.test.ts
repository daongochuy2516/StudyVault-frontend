import { describe, expect, it } from 'vitest';
import {
  SVLF_ALLOWED_HTML,
  SVLF_FORMAT,
  SVLF_KEYS,
  SVLF_LIMITS,
  SVLF_QUIZ_VERSION,
  SVLF_VERSION,
  extractMarkdownBlocks,
  parseLessonInput,
  parseSvlf,
} from '../../formats';
import { lessonExampleOutput } from './common';
import {
  ALL_TEMPLATES,
  BATCH_END,
  BATCH_MORE,
  LESSON_TEMPLATES,
  PAPER_TEMPLATES,
  PDF_TEMPLATES,
  QUIZ_EMBED_EXAMPLE,
  QUIZ_TEMPLATES,
  SPEC_SVLF,
  TEMPLATES,
  WIZARD_TEMPLATES,
  defaultOptions,
  findTemplate,
  getTemplate,
  resolveOptions,
  templatesFor,
  type PromptTemplate,
} from './index';
import { FAITHFUL_LENGTH_TEXT, FAITHFUL_TRANSLATE_TEXT } from './lessonConvert';
import { EXAM_TRANSLATE_TEXT } from './lessonSolveExam';

const PLACEHOLDER = /\{\{|\}\}/;
const FENCE4 = '````';

/** Mặc định, từng lựa chọn của mỗi `select`, biên `number`, bật/tắt `boolean`. */
function variants(t: PromptTemplate): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = [{}, defaultOptions(t.options)];
  for (const o of t.options) {
    if (o.kind === 'select') for (const c of o.choices) out.push({ [o.key]: c.value });
    if (o.kind === 'number') out.push({ [o.key]: o.min }, { [o.key]: o.max });
    if (o.kind === 'boolean') out.push({ [o.key]: !o.default });
  }
  return out;
}

/** Tách ví dụ đầu ra: khối SVLF, danh sách ảnh, dòng trạng thái. */
function splitExample(example: string) {
  const ex = extractMarkdownBlocks(example);
  const after = example.slice(example.lastIndexOf(`\n${FENCE4}\n`) + FENCE4.length + 2);
  const images = [...after.matchAll(/^- ([^:\s]+):/gm)].map((m) => m[1]);
  return { ex, after, images };
}

describe('đặc tả SVLF', () => {
  it('ghi đúng format / version / khoá / giới hạn / thẻ HTML của parser', () => {
    expect(SPEC_SVLF).toContain(`format: ${SVLF_FORMAT}`);
    expect(SPEC_SVLF).toContain(`version: ${SVLF_VERSION}`);
    expect(SPEC_SVLF).toContain(`(SVLF) v${SVLF_VERSION}`);
    for (const key of SVLF_KEYS) expect(SPEC_SVLF).toContain(`"${key}`);
    for (const tag of SVLF_ALLOWED_HTML) expect(SPEC_SVLF).toContain(`<${tag}>`);
    expect(SPEC_SVLF).toContain(`"title" tối đa ${SVLF_LIMITS.title} ký tự`);
    expect(SPEC_SVLF).toContain(`"summary" tối đa ${SVLF_LIMITS.summary} ký tự`);
    expect(SPEC_SVLF).toContain(
      `tối đa ${SVLF_LIMITS.tags} thẻ, mỗi thẻ tối đa ${SVLF_LIMITS.tag} ký tự`,
    );
    expect(SPEC_SVLF).toContain(`tối đa ${SVLF_LIMITS.tocText} ký tự`);
    expect(SPEC_SVLF).toContain(`tối đa ${SVLF_LIMITS.assetName} ký tự`);
    expect(SPEC_SVLF).toContain('tối đa 500.000 ký tự');
    for (const callout of ['NOTE', 'TIP', 'IMPORTANT', 'WARNING', 'CAUTION']) {
      expect(SPEC_SVLF).toContain(`> [!${callout}]`);
    }
    expect(SPEC_SVLF).toContain('<!-- pagebreak -->');
    expect(SPEC_SVLF).toContain('asset:hinh-N.png');
    expect(SPEC_SVLF).toContain(BATCH_MORE);
    expect(SPEC_SVLF).toContain(`ghi "${BATCH_END}"`);
    expect(SPEC_SVLF).toContain('thì viết \\$');
  });

  it('dấu $ viết \\$ theo đặc tả không mở công thức và không làm parser báo gì', () => {
    const r = parseSvlf(
      `---\nformat: ${SVLF_FORMAT}\nversion: ${SVLF_VERSION}\ntitle: T\n---\n\n## Mục\n\nGiá 5\\$ và 3\\$, biến \`$PATH\`.`,
    );
    expect(r.errors).toEqual([]);
    expect(r.warnings).toEqual([]);
    expect(r.data?.body).toContain('Giá 5\\$ và 3\\$');
  });

  it('SVLF_VERSION là 2 (P6-16 bước 2), parser vẫn nhận bài v1', () => {
    expect(SVLF_VERSION).toBe(2);
    expect(SVLF_QUIZ_VERSION).toBe(2);
    const v1 = parseSvlf(
      `---\nformat: ${SVLF_FORMAT}\nversion: 1\ntitle: T\n---\n\n## Mục\n\nNội dung.`,
    );
    expect(v1.errors).toEqual([]);
    expect(v1.warnings).toEqual([]);
    expect(v1.data?.frontMatter.version).toBe(1);
  });

  it('câu hỏi nhúng :::quiz: ví dụ inline và dạng tham chiếu trong đặc tả qua parser không lỗi, không cảnh báo', () => {
    expect(SPEC_SVLF).toContain(`\n\n${QUIZ_EMBED_EXAMPLE}\n\n`);
    expect(SPEC_SVLF).toContain('CHỈ thêm khi nhiệm vụ ở trên');
    expect(SPEC_SVLF).toContain(`"version: ${SVLF_QUIZ_VERSION}"`);
    const ref = /ví dụ (:::quiz item="[^"]+" ref="[^"]+")/.exec(SPEC_SVLF)?.[1];
    expect(ref).toBeTruthy();
    const doc = `---\nformat: ${SVLF_FORMAT}\nversion: ${SVLF_VERSION}\ntitle: T\n---\n\n## Mục\n\nNội dung.\n\n${QUIZ_EMBED_EXAMPLE}\n\n${ref}\n`;
    const r = parseSvlf(doc);
    expect(r.errors).toEqual([]);
    expect(r.warnings).toEqual([]);
    expect(r.toc.map((e) => e.text)).toEqual(['Mục']);
    // Dấu \ của LaTeX viết \\ trong JSON → câu hỏi nhận đúng "\cdot"; viết một dấu là JSON hỏng.
    const inline = QUIZ_EMBED_EXAMPLE.slice(
      QUIZ_EMBED_EXAMPLE.indexOf('{'),
      QUIZ_EMBED_EXAMPLE.lastIndexOf('}') + 1,
    );
    expect((JSON.parse(inline) as { explanation: string }).explanation).toContain('1 \\cdot 2^5');
    const broken = parseSvlf(doc.replaceAll('\\\\cdot', '\\cdot'));
    expect(broken.warnings.map((w) => w.code)).toEqual(['W_QUIZ_JSON']);
    // \frac, \times… một dấu là escape JSON hợp lệ (form feed, tab): JSON đọc được nhưng công thức hỏng,
    // trình soạn báo W_QUIZ_ESCAPE thay vì im lặng.
    const silent = parseSvlf(doc.replaceAll('\\\\cdot', '\\frac'));
    expect(silent.warnings.map((w) => w.code)).toEqual(['W_QUIZ_ESCAPE']);
    expect(silent.warnings[0]?.params).toEqual({ seq: '\\frac' });
    // Cùng bài mà ghi version 1: vẫn đọc được, chỉ nhắc nâng version.
    const v1 = parseSvlf(doc.replace(`version: ${SVLF_VERSION}`, 'version: 1'));
    expect(v1.errors).toEqual([]);
    expect(v1.warnings.map((w) => w.code)).toEqual(['W_QUIZ_V1']);
  });

  it('chỉ còn một chỗ trống {{batchRule}}', () => {
    expect([...new Set([...SPEC_SVLF.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]))]).toEqual([
      'batchRule',
    ]);
  });

  it('khung mẫu trong đặc tả là SVLF hợp lệ, không cảnh báo', () => {
    const ex = extractMarkdownBlocks(SPEC_SVLF);
    expect(ex.fenced).toBe(true);
    expect(ex.blocks).toHaveLength(1);
    const r = parseSvlf(ex.blocks[0]!);
    expect(r.errors).toEqual([]);
    expect(r.warnings).toEqual([]);
    expect(r.toc.map((e) => e.depth)).toEqual([2, 3]);
  });

  it('quy tắc front matter của đặc tả (nháy kép khi có # hoặc ký tự đặc biệt ở đầu) khớp parser', () => {
    const doc = (fm: string) =>
      `---\nformat: ${SVLF_FORMAT}\nversion: ${SVLF_VERSION}\n${fm}\n---\n\n## Mục\n\nNội dung.`;
    const ok = parseSvlf(
      doc(
        [
          'title: "Bài 3 #2: [Mảng] và \\"con trỏ\\" \\\\ C"',
          'summary: Câu 1: đổi hệ; C# và C++ cơ bản',
          'tags: [lập trình, "C#", "a, b"]',
          'layout: paged',
        ].join('\n'),
      ),
    );
    expect(ok.errors).toEqual([]);
    expect(ok.data?.frontMatter).toMatchObject({
      title: 'Bài 3 #2: [Mảng] và "con trỏ" \\ C',
      summary: 'Câu 1: đổi hệ; C# và C++ cơ bản',
      tags: ['lập trình', 'C#', 'a, b'],
      layout: 'paged',
    });
    // Không theo quy tắc thì hỏng: "#" sau khoảng trắng thành chú thích, "[" ở đầu thành danh sách,
    // khoá con lồng bên trong là E_YAML.
    expect(parseSvlf(doc('title: Bài 3 #2')).data?.frontMatter.title).toBe('Bài 3');
    expect(parseSvlf(doc('title: [Mảng] cơ bản')).errors.map((e) => e.code)).toEqual(['E_YAML']);
    expect(parseSvlf(doc('title: T\nmeta:\n  author: A')).errors.map((e) => e.code)).toEqual([
      'E_YAML',
    ]);
  });

  it('dòng trạng thái lô giống mẫu quiz', () => {
    const quiz = QUIZ_TEMPLATES[0]!.render();
    expect(quiz).toContain(BATCH_MORE);
    expect(quiz).toContain(`"${BATCH_END}"`);
  });
});

describe('danh mục mẫu', () => {
  it('đủ bảy mẫu, id không trùng; wizard (TEMPLATES / getTemplate) thấy mẫu quiz và bài học, không thấy SVAF / PDF', () => {
    expect(ALL_TEMPLATES.map((t) => t.id)).toEqual([
      'quiz-extract',
      'quiz-generate',
      'quiz-solve',
      'lesson-convert',
      'lesson-solve-exam',
      'pdf-exam-key',
      'pdf-document',
    ]);
    expect(TEMPLATES).toEqual(WIZARD_TEMPLATES);
    expect(WIZARD_TEMPLATES).toEqual([...QUIZ_TEMPLATES, ...LESSON_TEMPLATES]);
    expect(WIZARD_TEMPLATES.some((t) => t.output === 'svaf' || t.output === 'pdf')).toBe(false);
    expect(templatesFor('svqf')).toEqual(QUIZ_TEMPLATES);
    expect(templatesFor('svlf')).toEqual(LESSON_TEMPLATES);
    expect(templatesFor('svaf')).toEqual(PAPER_TEMPLATES);
    expect(templatesFor('pdf')).toEqual(PDF_TEMPLATES);
    for (const t of ALL_TEMPLATES) expect(findTemplate(t.id)).toBe(t);
    expect(getTemplate('lesson-convert')).toBe(findTemplate('lesson-convert'));
    expect(getTemplate('lesson-solve-exam')).toBe(findTemplate('lesson-solve-exam'));
    expect(getTemplate('pdf-exam-key')).toBeUndefined();
    expect(getTemplate('pdf-document')).toBeUndefined();
    expect(findTemplate('khong-co')).toBeUndefined();
  });
});

describe.each(LESSON_TEMPLATES.map((t) => [t.id, t] as const))('%s', (_, t) => {
  it('khai báo hợp lệ', () => {
    expect(t.version).toBe(4);
    expect(t.output).toBe('svlf');
    expect(t.outputVersion).toBe(SVLF_VERSION);
    expect(t.title && t.description && t.attachHint).toBeTruthy();
    const keys = t.options.map((o) => o.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys).toContain('language');
    expect(keys).toContain('batchSize');
    expect(resolveOptions(t.options, defaultOptions(t.options))).toEqual(defaultOptions(t.options));
    const badDefaults = t.options.filter(
      (o) =>
        (o.kind === 'select' && !o.choices.some((c) => c.value === o.default)) ||
        (o.kind === 'number' && (o.default < o.min || o.default > o.max)),
    );
    expect(badDefaults).toEqual([]);
  });

  it('tuỳ chọn sai kiểu / ngoài phạm vi / lạ → mặc định; khoá lạ bị bỏ', () => {
    const junk: Record<string, unknown> = { extra: 1 };
    for (const o of t.options) {
      junk[o.key] = o.kind === 'number' ? o.max + 1 : o.kind === 'boolean' ? 'yes' : 'khong-co';
    }
    expect(resolveOptions(t.options, junk)).toEqual(defaultOptions(t.options));
    expect(t.render(junk)).toBe(t.render());
    expect(resolveOptions(t.options, { batchSize: '3' }).batchSize).toBe(3);
    expect(resolveOptions(t.options, { batchSize: 0 }).batchSize).toBe(5);
    expect(resolveOptions(t.options, { batchSize: 2.5 }).batchSize).toBe(5);
  });

  it('render() không còn {{…}}, luôn có đặc tả SVLF và khung ````markdown', () => {
    for (const v of variants(t)) {
      const prompt = t.render(v);
      expect({ options: v, leftover: prompt.match(PLACEHOLDER) }).toEqual({
        options: v,
        leftover: null,
      });
      expect(prompt).toContain(`format: ${SVLF_FORMAT}`);
      expect(prompt).toContain(`${FENCE4}markdown`);
      // Mẫu bài học không nói gì về JSON / SVQF.
      expect(prompt).not.toContain('studyvault.quiz');
    }
    expect(t.render()).toBe(t.render(defaultOptions(t.options)));
  });

  it('tuỳ chọn được điền vào prompt', () => {
    expect(t.render({ batchSize: 3 })).toContain('mỗi lô tối đa 3 ');
    for (const o of t.options) {
      if (o.kind !== 'select') continue;
      // Độ dài của lesson-convert bị bỏ qua khi "giữ sát tài liệu" (mặc định) nên thử với phong cách khác.
      const base = t.id === 'lesson-convert' && o.key === 'length' ? { style: 'summary' } : {};
      for (const c of o.choices) {
        expect(t.render({ ...base, [o.key]: c.value })).toContain(c.text);
      }
    }
  });

  it('ví dụ đầu ra: một khối ````markdown, qua parser không lỗi, không cảnh báo', () => {
    expect(t.example.startsWith(`${FENCE4}markdown\n---\n`)).toBe(true);
    expect(t.example.trimEnd()).toMatch(/HẾT$/);
    const { ex, images } = splitExample(t.example);
    expect(ex.fenced).toBe(true);
    expect(ex.blocks).toHaveLength(1);
    const r = parseLessonInput(t.example);
    expect(r.errors).toEqual([]);
    expect(r.warnings).toEqual([]);
    expect(r.data?.frontMatter.title).toBeTruthy();
    expect(r.toc.length).toBeGreaterThan(1);
    expect(r.toc[0]?.depth).toBe(2);
    // Danh sách "Ảnh cần tải lên" khớp đúng các asset: trong bài.
    expect(images).toEqual(r.assetRefs);
    // Không có URL ảnh bịa.
    expect(r.data?.body).not.toMatch(/!\[[^\]]*\]\(https?:/);
  });

  it('nội dung prompt (snapshot: prompt đổi thì phải tăng version mẫu)', () => {
    expect({ version: t.version, prompt: t.render() }).toMatchSnapshot('mặc định');
  });
});

describe('lesson-convert', () => {
  const t = findTemplate('lesson-convert')!;

  it('giữ sát tài liệu (mặc định): chép trung thành, không sửa chính tả, bỏ qua độ dài', () => {
    const prompt = t.render();
    expect(prompt).toContain('Chép TRUNG THÀNH');
    expect(prompt).toContain('Không sửa chính tả');
    expect(prompt).toContain(`Độ dài: ${FAITHFUL_LENGTH_TEXT}`);
    expect(t.render({ length: 'short' })).toBe(prompt);
    expect(prompt).toContain('không thêm câu hỏi tự kiểm tra');
    expect(prompt).toContain('giữ ngôn ngữ của tài liệu');
  });

  it('phong cách khác thì độ dài có tác dụng; bật tự kiểm tra', () => {
    const prompt = t.render({ style: 'summary', length: 'short', withSelfCheck: true });
    expect(prompt).toContain('tóm tắt để ôn thi');
    expect(prompt).toContain('Độ dài: ngắn gọn');
    expect(prompt).not.toContain(FAITHFUL_LENGTH_TEXT);
    expect(prompt).toContain('### Tự kiểm tra');
    expect(prompt).toContain('<summary>Xem đáp án</summary>');
    expect(t.render({ style: 'explain' })).toContain('Độ dài: tuỳ nội dung');
    expect(t.render({ style: 'summary', length: 'long' })).toContain('Độ dài: chi tiết');
    // Tự kiểm tra là phần cuối của mục, sau callout ý cần nhớ của phong cách tóm tắt.
    expect(prompt).toContain('đặt sau callout ý cần nhớ (nếu có)');
  });

  it('dịch khi giữ sát tài liệu: nói rõ dịch sát nghĩa thay cho giữ câu chữ', () => {
    expect(t.render()).not.toContain(FAITHFUL_TRANSLATE_TEXT);
    for (const language of ['vi', 'en']) {
      expect(t.render({ language })).toContain(FAITHFUL_TRANSLATE_TEXT);
      expect(t.render({ language, style: 'summary' })).not.toContain(FAITHFUL_TRANSLATE_TEXT);
    }
  });

  it('câu hỏi nhúng (withQuiz): mặc định tắt; bật thì dạy khối :::quiz, đặt trước "### Tự kiểm tra"', () => {
    const off = t.render();
    expect(off).toContain('Câu hỏi nhúng: không thêm khối ":::quiz".');
    expect(off).not.toContain('thêm 1–3 câu hỏi nhúng');
    const on = t.render({ withQuiz: true });
    expect(on).toContain('Câu hỏi nhúng: cuối mỗi mục "## " thêm 1–3 câu hỏi nhúng ":::quiz"');
    expect(on).toContain('trước mục con "### Tự kiểm tra" (nếu có)');
    expect(on).toContain(`Bài có khối :::quiz phải ghi "version: ${SVLF_QUIZ_VERSION}"`);
    expect(on).toContain(QUIZ_EMBED_EXAMPLE);
  });

  it('làm đúng hướng dẫn withQuiz (khối cuối mỗi mục "## ") thì ví dụ vẫn hợp lệ, không cảnh báo', () => {
    const src = extractMarkdownBlocks(t.example).blocks[0]!;
    const withQuiz = src
      .replace(/\n\n## 2\.2\./, `\n\n${QUIZ_EMBED_EXAMPLE}\n\n## 2.2.`)
      .concat(`\n\n${QUIZ_EMBED_EXAMPLE}\n`);
    expect(withQuiz.split(':::quiz')).toHaveLength(3);
    const r = parseSvlf(withQuiz, { assets: ['hinh-1.png'] });
    expect(r.errors).toEqual([]);
    expect(r.warnings).toEqual([]);
    expect(r.toc).toEqual(parseSvlf(src).toc);
  });

  it('snapshot biến thể: tóm tắt ôn thi, ngắn, có tự kiểm tra và câu hỏi nhúng, tiếng Việt, 3 mục mỗi lô', () => {
    expect(
      t.render({
        style: 'summary',
        length: 'short',
        withSelfCheck: true,
        withQuiz: true,
        language: 'vi',
        batchSize: 3,
      }),
    ).toMatchSnapshot();
  });
});

describe('lesson-solve-exam', () => {
  const t = findTemplate('lesson-solve-exam')!;

  it('mặc định: lời giải từng bước, ô đáp án cuối, ghi chú chưa chắc chắn, ngắt trang giữa đề', () => {
    const prompt = t.render();
    expect(prompt).toContain('**Đáp án cuối:**');
    expect(prompt).toContain('**Chưa chắc chắn:**');
    expect(prompt).toContain('chi tiết từng bước');
    expect(prompt).toContain('<!-- pagebreak -->');
    expect(prompt).toContain('KHÔNG ghi khoá "layout"');
    expect(prompt).not.toContain('<summary>Xem lời giải</summary>');
  });

  it('không tự thêm câu hỏi nhúng: đặc tả chỉ cho khi được yêu cầu', () => {
    const prompt = t.render();
    expect(prompt).toContain('CHỈ thêm khi nhiệm vụ ở trên');
    expect(prompt).not.toContain('thêm 1–3 câu hỏi nhúng');
  });

  it('giấu lời giải, mỗi đề một trang', () => {
    const prompt = t.render({ hideSolution: true, layout: 'paged' });
    expect(prompt).toContain('<summary>Xem lời giải</summary>');
    expect(prompt).toContain(
      '<summary>Xem lời giải</summary>, một dòng trống, dòng "**Lời giải.**"',
    );
    expect(prompt).toContain('"layout: paged"');
  });

  it('dịch: đề dịch sát nghĩa thay cho chép nguyên văn, nhãn cố định không dịch', () => {
    expect(t.render()).not.toContain(EXAM_TRANSLATE_TEXT);
    for (const language of ['vi', 'en']) {
      const prompt = t.render({ language });
      expect(prompt).toContain(EXAM_TRANSLATE_TEXT);
      expect(prompt).toContain('"**Đáp án cuối:**", "**Chưa chắc chắn:**" giữ nguyên');
    }
  });

  it('làm đúng hướng dẫn "layout: paged" (sau dòng tags) và giấu lời giải thì vẫn hợp lệ', () => {
    const src = extractMarkdownBlocks(t.example).blocks[0]!;
    const paged = src.replace(/^(tags: .*)$/m, '$1\nlayout: paged');
    const r = parseSvlf(paged);
    expect(r.errors).toEqual([]);
    expect(r.data?.frontMatter.layout).toBe('paged');

    const hidden = src.replace(
      /\*\*Lời giải\.\*\*\n\n([\s\S]*?)(?=\n\n### |\n\n<!-- pagebreak -->|$)/g,
      '<details>\n<summary>Xem lời giải</summary>\n\n**Lời giải.**\n\n$1\n\n</details>',
    );
    expect(hidden.match(/<details>/g)).toHaveLength(3);
    const h = parseSvlf(hidden);
    expect(h.errors).toEqual([]);
    expect(h.warnings).toEqual([]);
  });

  it('chia lô theo quy tắc (cắt ở đầu câu, lặp front matter) rồi nối lại bằng bài gốc', () => {
    const src = extractMarkdownBlocks(t.example).blocks[0]!;
    const original = parseSvlf(src).data!;
    const end = src.indexOf('\n---\n', 4) + 5;
    const frontMatter = src.slice(0, end);
    const cut = original.body.indexOf('### Câu 2.');
    const outputs = [
      lessonExampleOutput(frontMatter + '\n' + original.body.slice(0, cut), [], BATCH_MORE),
      lessonExampleOutput(frontMatter + '\n' + original.body.slice(cut), [], BATCH_END),
    ];
    expect(outputs[0]!.trimEnd().endsWith(BATCH_MORE)).toBe(true);
    const parsed = outputs.map((o) => parseLessonInput(o));
    for (const p of parsed) expect(p.errors).toEqual([]);
    // Lô sau bắt đầu giữa đề (### không có ## phía trước): chỉ cảnh báo nhảy cấp khi kiểm riêng.
    expect(parsed[1]!.warnings.map((w) => w.code)).toEqual(['W_HEADING_SKIP']);
    // Front matter giống hệt nhau; nối thân bài theo thứ tự ra đúng bài gốc, không cảnh báo.
    expect(parsed[1]!.data!.frontMatter).toEqual(parsed[0]!.data!.frontMatter);
    const joined = parsed.map((p) => p.data!.body).join('\n\n');
    expect(joined).toBe(original.body);
    expect(parseSvlf(frontMatter + '\n' + joined).warnings).toEqual([]);
  });

  it('snapshot biến thể: ngắn gọn, giấu lời giải, mỗi đề một trang, 2 câu mỗi lô', () => {
    expect(
      t.render({ detail: 'brief', hideSolution: true, layout: 'paged', batchSize: 2 }),
    ).toMatchSnapshot();
  });
});
