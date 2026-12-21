// SVAF v1 (StudyVault Answer-key Format): bảng đáp án của đề thi PDF (D-53). Chỉ chứa đáp án theo số
// câu in trên đề; web hiện nguyên file PDF làm đề và phiếu trả lời theo số câu.
// Đặc tả: docs/project/baseline/07-content-formats.md §3. Schema ở đây là nguồn sự thật.
//
// Mỗi lô SVAF được đổi thành một tài liệu SVQF "giả" (đề "Câu {nhãn}", phương án A, B…, khoá thứ tự,
// trang ghi ở "source"), rồi đi qua đúng đường của SVQF: kiểm đáp án, gộp lô, cảnh báo, prompt sửa lỗi,
// import_quiz, chấm ở server. Đường dẫn lỗi giữ nguyên chỉ số phần / câu của lô SVAF.
import { z } from 'zod';
import type { ImportPayload, ImportQuestion, QuestionType } from '../features/quiz/types';
import { normalizeForSearch } from '../lib/text';
import { extractJson, normalizeText, type JsonIssue } from './extractJson';
import type { FormatIssue, IssueParams, PathSegment } from './issues';
import {
  LANGUAGE_RE,
  OPTION_LETTERS,
  SVQF_FORMAT,
  SVQF_LIMITS,
  SVQF_VERSION,
  deepNfc,
  normalizeSectionKey,
  parseSvqf,
  runSchema,
  type SvqfParseResult,
} from './svqf';
import { latexRepairWarnings, type WarningOptions } from './warnings';

export const SVAF_FORMAT = 'studyvault.answerkey';
export const SVAF_VERSION = 1;

/** Giới hạn: dùng chung giới hạn của SVQF, thêm trường riêng của bảng đáp án. */
export const SVAF_LIMITS = {
  ...SVQF_LIMITS,
  label: 16,
  examCode: 32,
  /** Số trang tối đa của file PDF (và số trang ghi ở "page", "pages", "answerPages"). */
  page: 2000,
  answerPages: 50,
  /** Số câu ghi trên đề ("count" của phần). */
  count: 2000,
} as const;

/** Số phương án mặc định khi cả câu và phần không ghi "options". */
export const SVAF_DEFAULT_OPTIONS = 4;

export const SVAF_LABEL_RE = /^[\p{L}\p{N}][\p{L}\p{N}.()/-]{0,15}$/u;
export const SVAF_EXAM_CODE_RE = /^[\p{L}\p{N} ._-]+$/u;

const L = SVAF_LIMITS;
const LIMIT = { error: 'E_LIMIT' } as const;
const QUESTION_TYPE_VALUES = ['single', 'multiple', 'true_false', 'short_text'] as const;

// ---- Kiểu tài liệu ------------------------------------------------------------------------

export interface SvafQuestion {
  n: number;
  label?: string | null;
  type?: QuestionType | null;
  options?: number | null;
  answer: string | string[] | boolean;
  page?: number | null;
  explanation?: string | null;
  confidence?: 'high' | 'low' | null;
  note?: string | null;
}

export interface SvafSection {
  key?: string | null;
  title: string;
  description?: string | null;
  type?: QuestionType | null;
  options?: number | null;
  count?: number | null;
  questions: SvafQuestion[];
}

export interface SvafDocument {
  format: typeof SVAF_FORMAT;
  version: typeof SVAF_VERSION;
  title?: string | null;
  language?: string | null;
  examCode?: string | null;
  pages?: number | null;
  answerPages?: number[] | null;
  sections: SvafSection[];
}

/** Thông tin của cả bảng đáp án (không lưu thành câu hỏi). */
export interface SvafMeta {
  /** Số trang của file PDF theo AI ("pages"). */
  pages: number | null;
  examCode: string | null;
  /** Trang chứa đáp án / lời giải trong file PDF: phải bỏ trước khi giao đề (W_KEY_ANSWER_PAGES). */
  answerPages: number[];
}

export const EMPTY_SVAF_META: SvafMeta = { pages: null, examCode: null, answerPages: [] };

// ---- Schema zod ---------------------------------------------------------------------------

const text = (max: number) => z.string().trim().max(max, LIMIT);
const pageNumber = z.number().int().min(1).max(L.page, LIMIT);
const optionCount = z
  .number()
  .int({ error: 'E_OPTIONS_COUNT' })
  .min(L.minOptions, { error: 'E_OPTIONS_COUNT' })
  .max(L.maxOptions, { error: 'E_OPTIONS_COUNT' });

export const svafRootSchema = z.object(
  {
    format: z.literal(SVAF_FORMAT, { error: 'E_FORMAT' }),
    version: z.literal(SVAF_VERSION, { error: 'E_FORMAT' }),
    title: text(L.quizTitle).nullish(),
    language: text(L.language).toLowerCase().regex(LANGUAGE_RE, { error: 'E_INVALID' }).nullish(),
    examCode: z
      .string()
      .trim()
      .max(L.examCode, LIMIT)
      .regex(SVAF_EXAM_CODE_RE, { error: 'E_INVALID' })
      .nullish(),
    pages: pageNumber.nullish(),
    answerPages: z.array(pageNumber).max(L.answerPages, LIMIT).nullish(),
    sections: z.array(z.unknown()).min(1, { error: 'E_REQUIRED' }),
  },
  { error: (iss) => (iss.code === 'invalid_type' ? 'E_FORMAT' : undefined) },
);

export const svafSectionSchema = z.object({
  key: z.string().trim().max(64, LIMIT).nullish(),
  title: z.string().trim().min(1, { error: 'E_REQUIRED' }).max(L.sectionTitle, LIMIT),
  description: text(L.sectionDescription).nullish(),
  type: z.enum(QUESTION_TYPE_VALUES).nullish(),
  options: optionCount.nullish(),
  count: z.number().int().min(1).max(L.count, LIMIT).nullish(),
  questions: z.array(z.unknown()).min(1, { error: 'E_REQUIRED' }),
});

export const svafQuestionSchema = z.object({
  n: z.number().int().min(1).max(L.number, LIMIT),
  label: z
    .string()
    .trim()
    .max(L.label, LIMIT)
    .regex(SVAF_LABEL_RE, { error: 'E_INVALID' })
    .nullish(),
  type: z.enum(QUESTION_TYPE_VALUES).nullish(),
  options: optionCount.nullish(),
  answer: z.unknown().optional(),
  page: pageNumber.nullish(),
  explanation: text(L.explanation).nullish(),
  confidence: z.enum(['high', 'low']).nullish(),
  note: text(L.note).nullish(),
});

type ParsedRoot = z.infer<typeof svafRootSchema>;
type ParsedSection = z.infer<typeof svafSectionSchema>;
type ParsedQuestion = z.infer<typeof svafQuestionSchema>;

// ---- Đề giả, trang ----------------------------------------------------------------------

const isVietnamese = (language: string | null | undefined) =>
  !language || language.toLowerCase().startsWith('vi');

/** Đề giả của câu: "Câu 12" / "Câu 1a" (tiếng Việt), "Question 12" (ngôn ngữ khác). */
export function answerKeyStem(label: string, language?: string | null): string {
  return `${isVietnamese(language) ? 'Câu' : 'Question'} ${label}`;
}

/** Nhãn từ đề giả ("Câu 1a" → "1a"); null nếu không phải đề giả. */
export function labelFromStem(stem: string): string | null {
  const m = /^(?:Câu|Question) (\S{1,16})$/.exec(stem.trim());
  return m?.[1] ?? null;
}

/** "source" của câu: "tr. 3" (tiếng Việt), "p. 3" (ngôn ngữ khác). */
export function pageSourceRef(page: number, language?: string | null): string {
  return isVietnamese(language) ? `tr. ${page}` : `p. ${page}`;
}

/** Trang từ "source" ("tr. 3" / "p. 3" → 3); null nếu không đúng dạng. */
export function pageFromSourceRef(source: string | null | undefined): number | null {
  const m = /^(?:tr|p)\. (\d{1,5})$/.exec((source ?? '').trim());
  if (!m) return null;
  const page = Number(m[1]);
  return page >= 1 ? page : null;
}

// ---- SVAF → SVQF giả ----------------------------------------------------------------------

const record = (v: unknown): Record<string, unknown> | null =>
  v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;

export interface SvafConversion {
  /** Tài liệu SVQF giả (cùng chỉ số phần / câu với lô SVAF); null khi gốc lô hỏng. */
  doc: Record<string, unknown> | null;
  meta: SvafMeta | null;
  /** Lỗi riêng của SVAF (gốc, phần, trường của câu). Lỗi đáp án do parseSvqf bắt trên tài liệu giả. */
  errors: FormatIssue[];
}

/**
 * Kiểm một lô SVAF và dựng tài liệu SVQF giả. Câu có lỗi SVAF vẫn được dựng (giữ đúng chỉ số); lỗi SVQF
 * của chính câu đó nên bỏ qua (`questionErrorPaths` cho biết câu nào đã có lỗi).
 */
export function svafToSvqf(raw: unknown, batch: number): SvafConversion {
  const errors: FormatIssue[] = [];
  const rawRoot = record(raw);
  if (rawRoot?.format === SVQF_FORMAT) {
    errors.push({ code: 'E_FORMAT', path: 'format', batch, params: { reason: 'quiz' } });
    return { doc: null, meta: null, errors };
  }
  const root = runSchema<ParsedRoot>(svafRootSchema, raw, [], batch, errors);
  // Lỗi gốc E_FORMAT của bảng đáp án: `reason: 'svaf'` để thông điệp nói đúng định dạng cần (SVAF).
  for (const e of errors) {
    if (e.code === 'E_FORMAT' && e.params?.reason === undefined) {
      e.params = { ...e.params, reason: 'svaf' };
    }
  }
  if (!root || !rawRoot) return { doc: null, meta: null, errors };
  const language = root.language || null;
  const rawSections = Array.isArray(rawRoot.sections) ? rawRoot.sections : [];

  const sections = rawSections.map((rawSection: unknown, si) => {
    const base: PathSegment[] = ['sections', si];
    const section = runSchema<ParsedSection>(svafSectionSchema, rawSection, base, batch, errors);
    const rs = record(rawSection);
    const rawQuestions = Array.isArray(rs?.questions) ? rs.questions : [];
    const questions = rawQuestions.map((rq: unknown, qi) => {
      const q = runSchema<ParsedQuestion>(
        svafQuestionSchema,
        rq,
        [...base, 'questions', qi],
        batch,
        errors,
      );
      return synthQuestion(q, record(rq), section, language);
    });
    return {
      key: section?.key ?? (typeof rs?.key === 'string' ? rs.key : null),
      title: section?.title ?? (typeof rs?.title === 'string' ? rs.title : ''),
      ...(section?.description ? { description: section.description } : {}),
      questions,
    };
  });

  const doc: Record<string, unknown> = {
    format: SVQF_FORMAT,
    version: SVQF_VERSION,
    ...(root.title ? { title: root.title } : {}),
    ...(language ? { language } : {}),
    sections,
  };
  const meta: SvafMeta = {
    pages: root.pages ?? null,
    examCode: root.examCode || null,
    answerPages: [...new Set(root.answerPages ?? [])].sort((a, b) => a - b),
  };
  return { doc, meta, errors };
}

/** Câu SVQF giả từ câu SVAF (đã qua schema, hoặc thô khi có lỗi). */
function synthQuestion(
  q: ParsedQuestion | null,
  raw: Record<string, unknown> | null,
  section: ParsedSection | null,
  language: string | null,
): Record<string, unknown> {
  const n = q?.n ?? (typeof raw?.n === 'number' ? raw.n : null);
  const label = q?.label || (n !== null ? String(n) : '?');
  const type: QuestionType = q?.type ?? section?.type ?? 'single';
  const count = q?.options ?? section?.options ?? SVAF_DEFAULT_OPTIONS;
  const choice = type === 'single' || type === 'multiple';
  const out: Record<string, unknown> = {
    ...(n !== null ? { n } : {}),
    type,
    stem: answerKeyStem(label, language),
    ...(choice ? { options: OPTION_LETTERS.slice(0, count).map(String) } : {}),
    answer: q ? q.answer : raw?.answer,
    lockOptions: true,
  };
  if (q?.explanation) out.explanation = q.explanation;
  if (q?.page) out.source = pageSourceRef(q.page, language);
  if (q?.confidence) out.confidence = q.confidence;
  if (q?.note) out.note = q.note;
  return out;
}

/** "sections[i].questions[j]" của một lỗi; null nếu lỗi không thuộc câu nào. */
function questionKey(issue: FormatIssue): string | null {
  const m = /^sections\[(\d+)\]\.questions\[(\d+)\]/.exec(issue.path);
  return m ? `${issue.batch}|${m[1]}|${m[2]}` : null;
}

/**
 * Gộp lỗi SVAF với lỗi SVQF của tài liệu giả: bỏ lỗi SVQF của câu đã có lỗi SVAF (lỗi đó là hệ quả,
 * ví dụ số phương án sai làm chữ cái đáp án "ngoài phạm vi"), và lỗi SVQF của phần đã có lỗi phần.
 */
export function mergeKeyErrors(
  svafErrors: readonly FormatIssue[],
  svqfErrors: readonly FormatIssue[],
): FormatIssue[] {
  const questions = new Set(svafErrors.map(questionKey).filter((k) => k !== null));
  const sectionOf = (i: FormatIssue) => {
    const m = /^sections\[(\d+)\]/.exec(i.path);
    return m ? `${i.batch}|${m[1]}` : null;
  };
  const brokenSections = new Set(
    svafErrors.filter((e) => e.path !== '' && questionKey(e) === null).map(sectionOf),
  );
  const extra = svqfErrors.filter((e) => {
    const qk = questionKey(e);
    if (qk !== null && questions.has(qk)) return false;
    const sk = sectionOf(e);
    return sk === null || !brokenSections.has(sk);
  });
  return [...svafErrors, ...extra];
}

// ---- Kiểm, gộp lô --------------------------------------------------------------------------

export interface SvafParseOptions extends WarningOptions {
  /** Số trang của file PDF đã chọn (pdf.js numPages), để bắt W_KEY_PAGE_RANGE. */
  pdfPages?: number;
}

export interface AnswerKeyParseResult extends SvqfParseResult {
  meta: SvafMeta;
}

/** Gộp thông tin của các lô; mã đề khác nhau giữa các lô → lỗi E_INVALID ở "examCode". */
export function mergeAnswerKeyMeta(
  metas: readonly (SvafMeta | null)[],
  errors: FormatIssue[],
): SvafMeta {
  let pages: number | null = null;
  let examCode: string | null = null;
  const answerPages = new Set<number>();
  metas.forEach((m, batch) => {
    if (!m) return;
    pages ??= m.pages;
    if (m.examCode) {
      if (examCode === null) examCode = m.examCode;
      else if (normalizeForSearch(examCode) !== normalizeForSearch(m.examCode)) {
        errors.push({
          code: 'E_INVALID',
          path: 'examCode',
          batch,
          params: { reason: 'mismatch', examCode: m.examCode, expected: examCode },
        });
      }
    }
    for (const p of m.answerPages) answerPages.add(p);
  });
  return { pages, examCode, answerPages: [...answerPages].sort((a, b) => a - b) };
}

/** "count" ghi trên đề của mỗi phần, theo khoá phần sau khi gộp (khoá ghi rõ, hoặc tiêu đề). */
export function answerKeySectionCounts(
  raws: readonly unknown[],
  payload: ImportPayload,
): Map<string, { count: number; batch: number; si: number }> {
  const out = new Map<string, { count: number; batch: number; si: number }>();
  const byTitle = new Map(payload.sections.map((s) => [normalizeForSearch(s.title), s.key]));
  raws.forEach((raw, batch) => {
    const sections = record(raw)?.sections;
    if (!Array.isArray(sections)) return;
    sections.forEach((s: unknown, si) => {
      const rs = record(s);
      const count = rs?.count;
      if (typeof count !== 'number' || !Number.isInteger(count)) return;
      const explicit = typeof rs?.key === 'string' ? normalizeSectionKey(rs.key) : '';
      const key =
        explicit ||
        (typeof rs?.title === 'string' ? byTitle.get(normalizeForSearch(rs.title)) : undefined);
      if (key && !out.has(key)) out.set(key, { count, batch, si });
    });
  });
  return out;
}

const warnKey = (code: FormatIssue['code'], path: string, params: IssueParams): FormatIssue => ({
  code,
  path,
  batch: null,
  params,
});

/**
 * Cảnh báo riêng của bảng đáp án, trên dữ liệu đã gộp:
 * - W_KEY_COUNT: số câu của phần khác "count" ghi trên đề.
 * - W_KEY_LABEL_DUP: hai câu cùng nhãn hiển thị trong một phần.
 * - W_KEY_PAGE_RANGE: "page" / "answerPages" lớn hơn số trang của file, hoặc "pages" khác số trang thật.
 * - W_KEY_ANSWER_PAGES: file PDF còn trang đáp án (phải bỏ trước khi giao đề; trình nhập chặn Lưu).
 */
export function collectKeyWarnings(
  payload: ImportPayload,
  meta: SvafMeta,
  counts: ReadonlyMap<string, { count: number }>,
  options: { pdfPages?: number } = {},
): FormatIssue[] {
  const out: FormatIssue[] = [];
  const pdfPages = options.pdfPages;
  if (pdfPages !== undefined && meta.pages !== null && meta.pages !== pdfPages) {
    out.push(warnKey('W_KEY_PAGE_RANGE', 'pages', { pages: meta.pages, actual: pdfPages }));
  }
  payload.sections.forEach((section, si) => {
    const expected = counts.get(section.key)?.count;
    if (expected !== undefined && expected !== section.questions.length) {
      out.push(
        warnKey('W_KEY_COUNT', `sections[${si}].count`, {
          count: section.questions.length,
          expected,
        }),
      );
    }
    const labels = new Map<string, number>();
    section.questions.forEach((q, qi) => {
      const base = `sections[${si}].questions[${qi}]`;
      const label = labelFromStem(q.stem_md) ?? q.stem_md;
      const first = labels.get(label);
      if (first !== undefined) {
        out.push(warnKey('W_KEY_LABEL_DUP', `${base}.label`, { label, question: first + 1 }));
      } else labels.set(label, qi);
      const page = pageFromSourceRef(q.source_ref);
      if (pdfPages !== undefined && page !== null && page > pdfPages) {
        out.push(warnKey('W_KEY_PAGE_RANGE', `${base}.page`, { page, pages: pdfPages }));
      }
    });
  });
  if (pdfPages !== undefined) {
    meta.answerPages.forEach((page, i) => {
      if (page > pdfPages) {
        out.push(warnKey('W_KEY_PAGE_RANGE', `answerPages[${i}]`, { page, pages: pdfPages }));
      }
    });
  }
  if (meta.answerPages.length > 0) {
    out.push(
      warnKey('W_KEY_ANSWER_PAGES', 'answerPages', {
        pages: meta.answerPages.join(', '),
        count: meta.answerPages.length,
      }),
    );
  }
  return out;
}

/**
 * Kiểm một bảng đáp án SVAF hoặc nhiều lô (mảng tài liệu) rồi gộp thành ImportPayload (như parseSvqf:
 * phần cùng "key", câu nối theo thứ tự lô).
 */
export function parseAnswerKey(
  input: unknown,
  options: SvafParseOptions = {},
): AnswerKeyParseResult {
  const raws = (Array.isArray(input) ? input : [input]).map(deepNfc);
  const errors: FormatIssue[] = [];
  const fail = (meta: SvafMeta = EMPTY_SVAF_META): AnswerKeyParseResult => ({
    data: null,
    errors,
    warnings: [],
    notes: [],
    meta,
  });
  if (raws.length === 0) {
    errors.push({ code: 'E_FORMAT', path: '', batch: null });
    return fail();
  }
  const conversions = raws.map((raw, i) => svafToSvqf(raw, i));
  const svafErrors = conversions.flatMap((c) => c.errors);
  const meta = mergeAnswerKeyMeta(
    conversions.map((c) => c.meta),
    svafErrors,
  );
  if (conversions.some((c) => c.doc === null)) {
    errors.push(...svafErrors);
    return fail(meta);
  }
  const { pdfPages, ...warningOptions } = options;
  const res = parseSvqf(
    conversions.map((c) => c.doc),
    { ...warningOptions, answerKey: true },
  );
  errors.push(...mergeKeyErrors(svafErrors, res.errors));
  if (errors.length > 0 || !res.data) return fail(meta);
  const counts = answerKeySectionCounts(raws, res.data);
  const warnings = [
    ...res.warnings,
    ...collectKeyWarnings(res.data, meta, counts, pdfPages !== undefined ? { pdfPages } : {}),
  ];
  return { data: res.data, errors, warnings, notes: res.notes, meta };
}

export interface AnswerKeyInputResult extends AnswerKeyParseResult {
  source: 'svaf';
  /** Văn bản đã chuẩn hoá (dòng/cột của E_JSON tính trên chuỗi này). */
  text: string;
}

/**
 * Nhận văn bản dán (câu trả lời của AI, có thể nhiều khối ```json) chứa bảng đáp án SVAF. Dán nhầm SVQF
 * (bộ câu hỏi đầy đủ) → E_FORMAT `reason: 'quiz'` (dùng trình nhập quiz thường).
 */
export function parseAnswerKeyInput(
  input: string,
  options: SvafParseOptions = {},
): AnswerKeyInputResult {
  const extracted = extractJson(input);
  if (extracted.errors.length > 0) {
    return {
      source: 'svaf',
      text: extracted.text || normalizeText(input),
      data: null,
      errors: extracted.errors satisfies JsonIssue[],
      warnings: [],
      notes: [],
      meta: EMPTY_SVAF_META,
    };
  }
  const res = parseAnswerKey(extracted.batches, options);
  return {
    source: 'svaf',
    text: extracted.text,
    ...res,
    warnings: [...latexRepairWarnings(extracted.repairs), ...res.warnings],
  };
}

// ---- Bỏ trang khỏi file PDF ---------------------------------------------------------------

/**
 * Sau khi người soạn bỏ một số trang khỏi file PDF (trang đáp án, cắt bằng pdf-lib trên máy): đánh lại
 * "tr. N" của mọi câu theo file mới (trừ số trang đã bỏ đứng trước), câu nằm trên trang đã bỏ thì bỏ
 * trang; "pages" giảm theo số trang bỏ được; "answerPages" chỉ còn những trang chưa bỏ (đánh lại số).
 * `removed`: số trang trong file CŨ (từ 1). Hàm thuần, không đổi đầu vào.
 */
export function removePagesFromAnswerKey(
  payload: ImportPayload,
  meta: SvafMeta,
  removed: readonly number[],
): { payload: ImportPayload; meta: SvafMeta } {
  const gone = [...new Set(removed.filter((p) => Number.isInteger(p) && p >= 1))].sort(
    (a, b) => a - b,
  );
  if (gone.length === 0) return { payload, meta };
  const goneSet = new Set(gone);
  /** Trang mới của trang cũ `p`; null nếu `p` đã bị bỏ. */
  const remap = (p: number): number | null => {
    if (goneSet.has(p)) return null;
    let before = 0;
    for (const g of gone) {
      if (g >= p) break;
      before++;
    }
    return p - before;
  };
  const language = payload.language;
  const sections = payload.sections.map((s) => ({
    ...s,
    questions: s.questions.map((q) => {
      const page = pageFromSourceRef(q.source_ref);
      if (page === null) return q;
      const next = remap(page);
      const source_ref = next === null ? null : pageSourceRef(next, language);
      return source_ref === q.source_ref ? q : { ...q, source_ref };
    }),
  }));
  const pages =
    meta.pages === null
      ? null
      : Math.max(0, meta.pages - gone.filter((g) => g <= (meta.pages ?? 0)).length) || null;
  const answerPages = meta.answerPages.map(remap).filter((p): p is number => p !== null);
  return { payload: { ...payload, sections }, meta: { ...meta, pages, answerPages } };
}

// ---- ImportPayload → SVAF (xuất / round trip) ---------------------------------------------

function questionToSvaf(q: ImportQuestion, index: number): SvafQuestion {
  const n = q.number ?? index + 1;
  const label = labelFromStem(q.stem_md);
  const letterOf = (id: string) => OPTION_LETTERS[q.options.findIndex((o) => o.id === id)] ?? '';
  const ids = Array.isArray(q.answer) ? q.answer : [q.answer];
  const choice = q.type === 'single' || q.type === 'multiple';
  const page = pageFromSourceRef(q.source_ref);
  const doc: SvafQuestion = {
    n,
    ...(label !== null && label !== String(n) ? { label } : {}),
    ...(q.type !== 'single' ? { type: q.type } : {}),
    ...(choice && q.options.length !== SVAF_DEFAULT_OPTIONS ? { options: q.options.length } : {}),
    answer:
      q.type === 'true_false'
        ? q.answer === 'a'
        : q.type === 'short_text'
          ? [...ids]
          : q.type === 'single'
            ? letterOf(String(q.answer))
            : ids.map(letterOf),
  };
  if (page !== null) doc.page = page;
  if (q.explanation_md) doc.explanation = q.explanation_md;
  if (q.flags.includes('ai_unsure')) doc.confidence = 'low';
  return doc;
}

/** Dữ liệu đã gộp (hoặc câu đã lưu của một đề PDF) → tài liệu SVAF v1. */
export function payloadToSvaf(
  payload: ImportPayload,
  meta: SvafMeta = EMPTY_SVAF_META,
): SvafDocument {
  return {
    format: SVAF_FORMAT,
    version: SVAF_VERSION,
    ...(payload.title ? { title: payload.title } : {}),
    language: payload.language,
    ...(meta.examCode ? { examCode: meta.examCode } : {}),
    ...(meta.pages !== null ? { pages: meta.pages } : {}),
    ...(meta.answerPages.length > 0 ? { answerPages: [...meta.answerPages] } : {}),
    sections: payload.sections.map((s) => ({
      key: s.key,
      title: s.title,
      ...(s.description ? { description: s.description } : {}),
      questions: s.questions.map(questionToSvaf),
    })),
  };
}
