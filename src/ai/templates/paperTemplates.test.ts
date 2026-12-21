import { describe, expect, it } from 'vitest';
import { ITEM_FILE_LIMITS } from '../../api/itemFiles';
import {
  SVAF_FORMAT,
  SVAF_LIMITS,
  SVAF_VERSION,
  extractJson,
  isValidAssetName,
  parseAnswerKey,
  parseAnswerKeyInput,
  parseSvqf,
  quizAssetRefs,
} from '../../formats';
import {
  BATCH_END,
  IMAGE_LIST_TITLE,
  PDF_EXAM_EXAMPLE,
  PDF_FALLBACK_LINE,
  PDF_MAX_MB,
  PDF_READING_EXAMPLE,
  QUIZ_TEMPLATES,
  SPEC_PDF,
  SPEC_SVAF,
  SPEC_SVAF_RULES_SHORT,
  SPEC_SVLF,
  SPEC_SVQF,
  WIZARD_TEMPLATES,
  defaultOptions,
  fillTemplate,
  pdfDocument,
  pdfExamKey,
  type PromptTemplate,
} from './index';

const PLACEHOLDER = /\{\{|\}\}/;

function variants(t: PromptTemplate): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = [{}, defaultOptions(t.options)];
  for (const o of t.options) {
    if (o.kind === 'select') for (const c of o.choices) out.push({ [o.key]: c.value });
    if (o.kind === 'number') out.push({ [o.key]: o.min }, { [o.key]: o.max });
    if (o.kind === 'boolean') out.push({ [o.key]: !o.default });
  }
  return out;
}

/** Tên ảnh trong danh sách "Ảnh cần tải lên:" sau khối kết quả. */
function imageList(example: string): string[] {
  const at = example.indexOf(IMAGE_LIST_TITLE);
  if (at < 0) return [];
  return [...example.slice(at).matchAll(/^- ([^:\s]+):/gm)].map((m) => m[1]!);
}

describe('quy tắc chung của đặc tả (công thức, \\\\ trong JSON, ảnh, mermaid)', () => {
  it('SVQF: dấu công thức, \\\\ trong JSON, tên ảnh, mermaid, danh sách ảnh', () => {
    expect(SPEC_SVQF).toContain('KHÔNG viết công thức bằng \\( \\) hay \\[ \\]');
    expect(SPEC_SVQF).toContain('mỗi dấu \\ viết thành \\\\: "$\\\\frac{1}{2}$"');
    expect(SPEC_SVQF).toContain('![Hình: mô tả ngắn](asset:<tên>)');
    expect(SPEC_SVQF).toContain('"<key>-c<n>.png"');
    expect(SPEC_SVQF).toContain(`tối đa ${SVAF_LIMITS.sectionKey} ký tự`);
    expect(SPEC_SVQF).toContain('```mermaid');
    expect(SPEC_SVQF).toContain(`"${IMAGE_LIST_TITLE}"`);
    expect(SPEC_SVQF).toContain('CÔNG THỨC, ẢNH, SƠ ĐỒ:');
  });

  it('SVLF: luật dấu công thức / KaTeX, không dấu trích dẫn', () => {
    expect(SPEC_SVLF).toContain('KHÔNG viết công thức bằng \\( \\) hay \\[ \\]');
    expect(SPEC_SVLF).toContain('\\newcommand');
    expect(SPEC_SVLF).toContain('【…】');
  });

  it('SVAF: format / version / giới hạn của parser; khung JSON điền giá trị mẫu là SVAF hợp lệ', () => {
    expect(SPEC_SVAF).toContain(`"format": "${SVAF_FORMAT}"`);
    expect(SPEC_SVAF).toContain(`"version": ${SVAF_VERSION}`);
    expect(SPEC_SVAF).toContain(`"label" tối đa ${SVAF_LIMITS.label} ký tự`);
    expect(SPEC_SVAF).toContain(`tối đa\n  ${SVAF_LIMITS.examCode} ký tự`);
    expect(SPEC_SVAF).toContain('KHÔNG viết công thức bằng \\( \\) hay \\[ \\]');
    expect(SPEC_SVAF).toContain('"<key>-c<n>-giai.png"');
    expect(SPEC_SVAF_RULES_SHORT).not.toMatch(PLACEHOLDER);
    expect([...SPEC_SVAF.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1])).toEqual(
      expect.arrayContaining(['language', 'batchSize']),
    );
    // Mọi khoá trong khung đều được parser nhận.
    const skeleton = {
      format: SVAF_FORMAT,
      version: SVAF_VERSION,
      title: 'Đề',
      language: 'vi',
      examCode: '101',
      pages: 4,
      answerPages: [4],
      sections: [
        {
          key: 'p1',
          title: 'Phần I',
          description: 'Trắc nghiệm',
          type: 'single',
          options: 4,
          count: 1,
          questions: [
            {
              n: 1,
              label: '1a',
              type: 'single',
              options: 4,
              answer: 'B',
              page: 1,
              explanation: 'Vì…',
              confidence: 'low',
              note: 'Chữ mờ',
            },
          ],
        },
      ],
    };
    for (const k of Object.keys(skeleton)) expect(SPEC_SVAF).toContain(`"${k}"`);
    for (const k of Object.keys(skeleton.sections[0]!)) expect(SPEC_SVAF).toContain(`"${k}"`);
    for (const k of Object.keys(skeleton.sections[0]!.questions[0]!)) {
      expect(SPEC_SVAF).toContain(`"${k}"`);
    }
    expect(parseAnswerKey(skeleton).errors).toEqual([]);
  });

  it('PDF: dòng không tạo được file, cỡ file khớp giới hạn upload', () => {
    expect(SPEC_PDF).toContain(`"${PDF_FALLBACK_LINE}"`);
    expect(PDF_MAX_MB).toBe(ITEM_FILE_LIMITS.pdf.maxBytes / (1024 * 1024));
    expect(SPEC_PDF).toContain(`tối đa ${PDF_MAX_MB} MB`);
    expect([...SPEC_PDF.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1])).toEqual(['examKeyText']);
    expect(fillTemplate(SPEC_PDF, { examKeyText: '' })).not.toMatch(PLACEHOLDER);
  });
});

describe('ví dụ của mẫu quiz: ảnh, mermaid', () => {
  it.each(QUIZ_TEMPLATES.map((t) => [t.id, t] as const))(
    '%s: danh sách ảnh = các ảnh "asset:" trong ví dụ, tên hợp lệ',
    (_, t) => {
      const r = parseSvqf(extractJson(t.example).batches);
      expect(r.errors).toEqual([]);
      const refs = new Set(
        r.data!.sections.flatMap((s) =>
          s.questions.flatMap((q) => quizAssetRefs(q, { includeExplanation: true })),
        ),
      );
      expect(new Set(imageList(t.example))).toEqual(refs);
      for (const name of refs) expect(isValidAssetName(name)).toBe(true);
      expect(r.warnings.filter((w) => w.code !== 'W_LOW_CONFIDENCE')).toEqual([]);
    },
  );

  it('có ví dụ ảnh (quiz-solve) và mermaid (quiz-generate)', () => {
    const solve = QUIZ_TEMPLATES.find((t) => t.id === 'quiz-solve')!;
    const gen = QUIZ_TEMPLATES.find((t) => t.id === 'quiz-generate')!;
    expect(solve.example).toContain('](asset:p1-c2.png)');
    expect(imageList(solve.example)).toEqual(['p1-c2.png']);
    expect(gen.example).toContain('```mermaid');
  });
});

describe('danh mục', () => {
  it('wizard không có mẫu SVAF / PDF', () => {
    expect(WIZARD_TEMPLATES).not.toContain(pdfExamKey);
    expect(WIZARD_TEMPLATES).not.toContain(pdfDocument);
  });
});

describe('pdf-exam-key', () => {
  const t = pdfExamKey;

  it('khai báo hợp lệ', () => {
    expect(t.id).toBe('pdf-exam-key');
    expect(t.version).toBe(1);
    expect(t.output).toBe('svaf');
    expect(t.outputVersion).toBe(SVAF_VERSION);
    expect(t.title && t.description && t.attachHint).toBeTruthy();
    expect(t.description).not.toMatch(/Claude/);
    expect(t.options.map((o) => o.key)).toEqual(
      expect.arrayContaining(['answerSource', 'withExplanation', 'language', 'batchSize']),
    );
  });

  it('render() không còn {{…}} với mọi tuỳ chọn; chứa đặc tả SVAF', () => {
    for (const v of variants(t)) {
      const prompt = t.render(v);
      expect(prompt).not.toMatch(PLACEHOLDER);
      expect(prompt).toContain(`"format": "${SVAF_FORMAT}"`);
    }
    expect(t.render({ batchSize: 100 })).toContain('dài hơn 100 câu');
  });

  it('"count" tính mỗi ý a), b)… của câu đúng / sai là một câu (khớp W_KEY_COUNT)', () => {
    const prompt = t.render();
    expect(prompt).toContain('mỗi ý a), b)… của câu đúng / sai tính là một câu');
    expect(prompt).toContain('"count" là 16');
    // Ví dụ: phần đúng / sai có "count" bằng số mục trong "questions".
    const example = JSON.parse(/```json\n([\s\S]*?)\n```/.exec(t.example)![1]!) as {
      sections: { type?: string; count: number; questions: unknown[] }[];
    };
    for (const s of example.sections) expect(s.count).toBe(s.questions.length);
  });

  it('ví dụ đầu ra qua parser không lỗi, không cảnh báo ngoài câu "không chắc"', () => {
    const r = parseAnswerKeyInput(t.example);
    expect(r.errors).toEqual([]);
    expect(r.warnings.map((w) => w.code)).toEqual(['W_LOW_CONFIDENCE']);
    expect(r.data!.sections.length).toBeGreaterThan(1);
    expect(t.example.trimEnd()).toMatch(new RegExp(`${BATCH_END}$`));
  });

  it('nội dung prompt mặc định (snapshot: prompt đổi thì phải tăng version mẫu)', () => {
    expect({ version: t.version, prompt: t.render() }).toMatchSnapshot();
  });
});

describe('pdf-document', () => {
  const t = pdfDocument;

  it('khai báo hợp lệ', () => {
    expect(t.id).toBe('pdf-document');
    expect(t.version).toBe(1);
    expect(t.output).toBe('pdf');
    expect(t.outputVersion).toBe(1);
    expect(t.description).not.toMatch(/Claude/);
  });

  it('render() không còn {{…}}; luôn có dòng không tạo được PDF; đề thi thêm đặc tả SVAF', () => {
    for (const v of variants(t)) {
      const prompt = t.render(v);
      expect(prompt).not.toMatch(PLACEHOLDER);
      expect(prompt).toContain(`"${PDF_FALLBACK_LINE}"`);
    }
    expect(t.render({ kind: 'reading' })).not.toContain(SVAF_FORMAT);
    const exam = t.render({ kind: 'exam', count: 30 });
    expect(exam).toContain(`"format": "${SVAF_FORMAT}"`);
    expect(exam).toContain('Đề thi: 30 câu');
    // Dòng "Đã tạo: …" không mâu thuẫn với luật cuối của đặc tả SVAF.
    expect(exam).toContain('- Ngoài file PDF, dòng "Đã tạo: …", khối ```json');
    expect(exam).not.toContain('- Ngoài khối ```json, danh sách ảnh');
    expect(t.render({ kind: 'reading' })).not.toContain('Ngoài file PDF');
  });

  it('ví dụ: tài liệu đọc chỉ báo file; đề thi kèm bảng đáp án SVAF hợp lệ', () => {
    expect(PDF_READING_EXAMPLE).toMatch(/^Đã tạo: [a-z0-9-]+\.pdf \(\d+ trang\)/);
    expect(PDF_EXAM_EXAMPLE).toMatch(/^Đã tạo: [a-z0-9-]+\.pdf \(2 trang\)/);
    const r = parseAnswerKeyInput(PDF_EXAM_EXAMPLE, { pdfPages: 2 });
    expect(r.errors).toEqual([]);
    expect(r.warnings).toEqual([]);
    expect(t.example).toBe(PDF_EXAM_EXAMPLE);
  });

  it.each([
    ['tài liệu đọc', { kind: 'reading' }],
    ['đề thi', { kind: 'exam' }],
  ])('nội dung prompt: %s (snapshot: prompt đổi thì phải tăng version mẫu)', (_, opts) => {
    expect({ version: t.version, prompt: t.render(opts) }).toMatchSnapshot();
  });
});
