// SVQF v1 (StudyVault Quiz Format): schema zod, kiểm tra, gộp lô, chuyển sang ImportPayload và ngược lại.
// Đặc tả: docs/project/baseline/07-content-formats.md §1. Schema ở đây là nguồn sự thật.
import { z } from 'zod';
import type {
  ImportPayload,
  ImportQuestion,
  ImportSection,
  QuestionType,
  QuizAnswer,
  QuizOption,
} from '../features/quiz/types';
import { normalizeShortText } from '../features/quiz/engine/grade';
import { normalizeForSearch, removeDiacritics, slugify } from '../lib/text';
import {
  type FormatIssue,
  type IssueParams,
  type PathSegment,
  isErrorCode,
  pathToString,
} from './issues';
import { collectWarnings, type WarningOptions } from './warnings';

export const SVQF_FORMAT = 'studyvault.quiz';
export const SVQF_VERSION = 1;

/**
 * Đáp án short_text chuẩn hoá ra rỗng (chỉ có dấu kết hợp, khoảng trắng lạ như NEL / U+001C…):
 * không bao giờ chấm đúng được. Cùng phép chuẩn hoá với lúc chấm (engine/grade.ts
 * normalizeShortText = progress_normalize_text ở server); trigger questions_short_text_check
 * (013_srs.sql) từ chối đúng các đáp án này (invalid_question 'answer'). Lỗi E_EMPTY, params
 * `reason: 'normalized'`.
 */
export function isShortTextAnswerEmpty(answer: string): boolean {
  return normalizeShortText(answer) === '';
}

/** Giới hạn độ dài / số lượng; SQL (`import_quiz`, check constraint) phải khớp. */
export const SVQF_LIMITS = {
  questionsPerImport: 2000,
  /** Số phần sau khi gộp lô (import_quiz: c_max_sections). */
  sections: 50,
  quizTitle: 200,
  language: 20,
  sectionKey: 32,
  sectionTitle: 200,
  sectionDescription: 2000,
  stem: 5000,
  option: 2000,
  minOptions: 2,
  maxOptions: 10,
  explanation: 10000,
  tags: 20,
  tag: 50,
  source: 200,
  note: 2000,
  shortTextAnswers: 20,
  shortTextAnswer: 200,
  number: 99999,
} as const;

export const SECTION_KEY_RE = /^[a-z0-9_-]{1,32}$/;
/** Mã ngôn ngữ (đã viết thường) khớp check `quizzes.language`; chuỗi rỗng = không ghi. */
export const LANGUAGE_RE = /^(?:[a-z]{2,3}(?:-[a-z0-9]{2,8})*)?$/;

/** Chữ cái đáp án SVQF ↔ id phương án lưu trong DB (vị trí thứ i). */
export const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'] as const;
export const OPTION_IDS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'] as const;

export function letterToIndex(letter: string): number {
  const i = (OPTION_LETTERS as readonly string[]).indexOf(letter.trim().toUpperCase());
  return i;
}

export function letterToOptionId(letter: string): string | null {
  return OPTION_IDS[letterToIndex(letter)] ?? null;
}

export function optionIdToLetter(id: string): string | null {
  return OPTION_LETTERS[(OPTION_IDS as readonly string[]).indexOf(id)] ?? null;
}

/** Nhãn hai phương án của câu Đúng/Sai; giao diện và DB dùng chung. */
export const TRUE_FALSE_LABELS = { true: 'Đúng', false: 'Sai' } as const;
export const TRUE_FALSE_OPTIONS: readonly QuizOption[] = [
  { id: 'a', md: TRUE_FALSE_LABELS.true },
  { id: 'b', md: TRUE_FALSE_LABELS.false },
];

// ---- Kiểu tài liệu SVQF -----------------------------------------------------------------

export interface SvqfQuestion {
  n?: number | null;
  type?: QuestionType | null;
  stem: string;
  options?: string[] | null;
  /** Chữ cái (single) · mảng chữ cái (multiple) · boolean (true_false) · mảng chuỗi (short_text). */
  answer: string | string[] | boolean;
  explanation?: string | null;
  lockOptions?: boolean | null;
  tags?: string[] | null;
  difficulty?: 1 | 2 | 3 | null;
  source?: string | null;
  confidence?: 'high' | 'low' | null;
  note?: string | null;
}

export interface SvqfSection {
  key?: string | null;
  title: string;
  description?: string | null;
  questions: SvqfQuestion[];
}

export interface SvqfDocument {
  format: typeof SVQF_FORMAT;
  version: typeof SVQF_VERSION;
  title?: string | null;
  language?: string | null;
  sections: SvqfSection[];
}

// ---- Schema zod --------------------------------------------------------------------------
// Thông điệp lỗi của schema là mã lỗi (E_*). Lỗi không gắn mã thì `fallbackError` quyết định.
// Mảng `sections` / `questions` kiểm riêng từng phần tử để một câu hỏng không che lỗi câu khác.

const L = SVQF_LIMITS;
const LIMIT = { error: 'E_LIMIT' } as const;

const text = (max: number) => z.string().trim().max(max, LIMIT);
const required = (max: number, emptyCode: 'E_EMPTY' | 'E_REQUIRED') =>
  z.string().trim().min(1, { error: emptyCode }).max(max, LIMIT);

export const svqfRootSchema = z.object(
  {
    format: z.literal(SVQF_FORMAT, { error: 'E_FORMAT' }),
    version: z.literal(SVQF_VERSION, { error: 'E_FORMAT' }),
    title: text(L.quizTitle).nullish(),
    language: text(L.language).toLowerCase().regex(LANGUAGE_RE, { error: 'E_INVALID' }).nullish(),
    sections: z.array(z.unknown()).min(1, { error: 'E_REQUIRED' }),
  },
  { error: (iss) => (iss.code === 'invalid_type' ? 'E_FORMAT' : undefined) },
);

export const svqfSectionSchema = z.object({
  key: z.string().trim().max(64, LIMIT).nullish(),
  title: required(L.sectionTitle, 'E_REQUIRED'),
  description: text(L.sectionDescription).nullish(),
  questions: z.array(z.unknown()).min(1, { error: 'E_REQUIRED' }),
});

const QUESTION_TYPE_VALUES = ['single', 'multiple', 'true_false', 'short_text'] as const;

const questionShape = z.object({
  n: z.number().int().min(1).max(L.number, LIMIT).nullish(),
  type: z.enum(QUESTION_TYPE_VALUES).nullish(),
  stem: required(L.stem, 'E_EMPTY'),
  options: z.array(required(L.option, 'E_EMPTY')).nullish(),
  answer: z.unknown().optional(),
  explanation: text(L.explanation).nullish(),
  lockOptions: z.boolean().nullish(),
  tags: z.array(text(L.tag)).max(L.tags, LIMIT).nullish(),
  difficulty: z.literal([1, 2, 3]).nullish(),
  source: text(L.source).nullish(),
  confidence: z.enum(['high', 'low']).nullish(),
  note: text(L.note).nullish(),
});

type ParsedRoot = z.infer<typeof svqfRootSchema>;
type ParsedSection = z.infer<typeof svqfSectionSchema>;
export type ParsedQuestion = z.infer<typeof questionShape>;

export const svqfQuestionSchema = questionShape.superRefine((q, ctx) => {
  for (const issue of checkAnswer(q)) {
    ctx.addIssue({ code: 'custom', message: issue.code, path: issue.path, params: issue.params });
  }
});

const fallbackError: z.core.$ZodErrorMap = (iss) => {
  if (iss.code === 'invalid_type' && iss.input === undefined) return 'E_REQUIRED';
  if (iss.code === 'too_big') return 'E_LIMIT';
  return 'E_INVALID';
};

interface LocalIssue {
  code: FormatIssue['code'];
  path: PathSegment[];
  params?: IssueParams;
}

const isLetter = (v: unknown): v is string => typeof v === 'string' && /^\s*[A-Ja-j]\s*$/.test(v);

/** Ràng buộc giữa `type`, `options`, `answer` (07 §1.4). */
function checkAnswer(q: ParsedQuestion): LocalIssue[] {
  const out: LocalIssue[] = [];
  const type = q.type ?? 'single';
  const answer = q.answer;
  let optionCount: number | null = null;

  if (type === 'single' || type === 'multiple') {
    if (q.options == null) out.push({ code: 'E_REQUIRED', path: ['options'] });
    else if (q.options.length < L.minOptions || q.options.length > L.maxOptions) {
      out.push({
        code: 'E_OPTIONS_COUNT',
        path: ['options'],
        params: { count: q.options.length, min: L.minOptions, max: L.maxOptions },
      });
    } else optionCount = q.options.length;
  }

  if (answer === undefined || answer === null) {
    out.push({ code: 'E_REQUIRED', path: ['answer'] });
    return out;
  }

  const range = (letter: string, path: PathSegment[]) => {
    if (optionCount !== null && letterToIndex(letter) >= optionCount) {
      out.push({
        code: 'E_ANSWER_RANGE',
        path,
        params: { letter: letter.trim().toUpperCase(), optionCount },
      });
    }
  };

  switch (type) {
    case 'single':
      if (!isLetter(answer)) {
        out.push({ code: 'E_ANSWER_TYPE', path: ['answer'], params: { expected: 'letter' } });
      } else range(answer, ['answer']);
      break;
    case 'multiple': {
      if (!Array.isArray(answer)) {
        out.push({ code: 'E_ANSWER_TYPE', path: ['answer'], params: { expected: 'letters' } });
        break;
      }
      if (answer.length === 0) {
        out.push({ code: 'E_REQUIRED', path: ['answer'] });
        break;
      }
      const seen = new Set<string>();
      answer.forEach((a: unknown, i) => {
        if (!isLetter(a)) {
          out.push({ code: 'E_ANSWER_TYPE', path: ['answer', i], params: { expected: 'letter' } });
          return;
        }
        const up = a.trim().toUpperCase();
        if (seen.has(up)) {
          out.push({
            code: 'E_ANSWER_TYPE',
            path: ['answer', i],
            params: { expected: 'letter', reason: 'duplicate', letter: up },
          });
        }
        seen.add(up);
        range(a, ['answer', i]);
      });
      break;
    }
    case 'true_false':
      if (typeof answer !== 'boolean') {
        out.push({ code: 'E_ANSWER_TYPE', path: ['answer'], params: { expected: 'boolean' } });
      }
      break;
    case 'short_text': {
      if (!Array.isArray(answer) || answer.some((a: unknown) => typeof a !== 'string')) {
        out.push({ code: 'E_ANSWER_TYPE', path: ['answer'], params: { expected: 'strings' } });
        break;
      }
      const list = answer as string[];
      if (list.length === 0) out.push({ code: 'E_REQUIRED', path: ['answer'] });
      else if (list.length > L.shortTextAnswers) {
        out.push({
          code: 'E_LIMIT',
          path: ['answer'],
          params: { count: list.length, max: L.shortTextAnswers },
        });
      }
      list.forEach((a, i) => {
        if (a.trim() === '') out.push({ code: 'E_EMPTY', path: ['answer', i] });
        // Kiểm trên chuỗi đã trim (bản sẽ lưu): trim của JS bỏ cả U+FEFF, server thì không.
        else if (isShortTextAnswerEmpty(a.trim())) {
          out.push({ code: 'E_EMPTY', path: ['answer', i], params: { reason: 'normalized' } });
        } else if (a.trim().length > L.shortTextAnswer) {
          out.push({ code: 'E_LIMIT', path: ['answer', i], params: { max: L.shortTextAnswer } });
        }
      });
      break;
    }
  }
  return out;
}

/**
 * Chạy một schema, đổi issue zod sang FormatIssue (mã + đường dẫn tuyệt đối trong lô). Thông điệp của
 * schema là mã E_*; issue không gắn mã theo `fallbackError`. Dùng chung cho SVAF (svaf.ts).
 */
export function runSchema<T>(
  schema: z.ZodType<T>,
  value: unknown,
  base: PathSegment[],
  batch: number,
  errors: FormatIssue[],
): T | null {
  const res = schema.safeParse(value, { error: fallbackError });
  if (res.success) return res.data;
  for (const iss of res.error.issues) {
    const code = isErrorCode(iss.message) ? iss.message : 'E_INVALID';
    const path = [...base, ...iss.path.filter((p) => typeof p !== 'symbol')];
    const issue: FormatIssue = { code, path: pathToString(path), batch };
    const params = issueParams(iss);
    if (params) issue.params = params;
    errors.push(issue);
  }
  return null;
}

function issueParams(iss: z.core.$ZodIssue): IssueParams | undefined {
  if (iss.code === 'custom') return iss.params as IssueParams | undefined;
  if (iss.code === 'too_big') return { max: Number(iss.maximum) };
  if (iss.code === 'too_small') return { min: Number(iss.minimum) };
  if (iss.code === 'invalid_value') {
    return { expected: iss.values.map((v) => String(v)).join('|') };
  }
  return undefined;
}

/** Chuẩn hoá NFC mọi chuỗi (dữ liệu dán từ PDF hay ở dạng NFD). */
export function deepNfc(value: unknown): unknown {
  if (typeof value === 'string') return value.normalize('NFC');
  if (Array.isArray(value)) return value.map(deepNfc);
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    // defineProperty: khoá "__proto__" từ JSON.parse không được đổi prototype.
    for (const [k, v] of Object.entries(value)) {
      Object.defineProperty(out, k, {
        value: deepNfc(v),
        enumerable: true,
        writable: true,
        configurable: true,
      });
    }
    return out;
  }
  return value;
}

// ---- Gộp lô và chuyển đổi ---------------------------------------------------------------

/** Khoá phần hợp lệ `^[a-z0-9_-]{1,32}$` từ chuỗi bất kỳ ("P1" → "p1", "Phần 1" → "phan-1"); rỗng nếu không còn ký tự nào. */
export function normalizeSectionKey(raw: string): string {
  const key = removeDiacritics(raw.trim())
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, L.sectionKey)
    .replace(/-+$/g, '');
  return SECTION_KEY_RE.test(key) ? key : '';
}

export interface SvqfNote {
  /** Đường dẫn trong ImportPayload, vd `sections[0].questions[3].note`. */
  path: string;
  text: string;
}

export interface SvqfParseResult {
  /** null khi có lỗi. */
  data: ImportPayload | null;
  errors: FormatIssue[];
  warnings: FormatIssue[];
  /** Ghi chú `note` của từng câu (chỉ cho admin, không lưu vào câu hỏi). */
  notes: SvqfNote[];
}

export type SvqfParseOptions = WarningOptions;

interface ValidBatch {
  root: ParsedRoot;
  sections: { section: ParsedSection; questions: ParsedQuestion[] }[];
}

function validateBatch(raw: unknown, batch: number, errors: FormatIssue[]): ValidBatch | null {
  const before = errors.length;
  const root = runSchema(svqfRootSchema, raw, [], batch, errors);
  const rawSections = (raw as { sections?: unknown } | null)?.sections;
  const sections: ValidBatch['sections'] = [];
  if (Array.isArray(rawSections)) {
    rawSections.forEach((rawSection: unknown, si) => {
      const base: PathSegment[] = ['sections', si];
      const section = runSchema(svqfSectionSchema, rawSection, base, batch, errors);
      const rawQuestions = (rawSection as { questions?: unknown } | null)?.questions;
      const questions: ParsedQuestion[] = [];
      if (Array.isArray(rawQuestions)) {
        rawQuestions.forEach((rq: unknown, qi) => {
          const q = runSchema(svqfQuestionSchema, rq, [...base, 'questions', qi], batch, errors);
          if (q) questions.push(q);
        });
      }
      if (section) sections.push({ section, questions });
    });
  }
  return root && errors.length === before ? { root, sections } : null;
}

function countQuestions(raw: unknown): number {
  const sections = (raw as { sections?: unknown } | null)?.sections;
  if (!Array.isArray(sections)) return 0;
  let n = 0;
  for (const s of sections) {
    const qs = (s as { questions?: unknown } | null)?.questions;
    if (Array.isArray(qs)) n += qs.length;
  }
  return n;
}

function toAnswerAndOptions(q: ParsedQuestion): { options: QuizOption[]; answer: QuizAnswer } {
  const type = q.type ?? 'single';
  if (type === 'true_false') {
    return { options: TRUE_FALSE_OPTIONS.map((o) => ({ ...o })), answer: q.answer ? 'a' : 'b' };
  }
  if (type === 'short_text') {
    const list = [...new Set((q.answer as string[]).map((a) => a.trim()))];
    return { options: [], answer: list };
  }
  const options = (q.options ?? []).map((md, i) => ({ id: OPTION_IDS[i] ?? String(i), md }));
  if (type === 'single') return { options, answer: letterToOptionId(q.answer as string) ?? '' };
  const ids = (q.answer as string[]).map((a) => letterToOptionId(a) ?? '');
  return { options, answer: [...new Set(ids)].sort() };
}

/** Câu đã qua svqfQuestionSchema → dạng lưu (id phương án 'a'…, đáp án theo id). Dùng cả cho câu `:::quiz` inline (P6-16). */
export function toImportQuestion(q: ParsedQuestion): ImportQuestion {
  const { options, answer } = toAnswerAndOptions(q);
  const tags = [...new Set((q.tags ?? []).filter((t) => t !== ''))];
  return {
    number: q.n ?? null,
    type: q.type ?? 'single',
    stem_md: q.stem,
    options,
    answer,
    explanation_md: q.explanation || null,
    lock_options: q.lockOptions ?? false,
    tags,
    difficulty: q.difficulty ?? null,
    source_ref: q.source || null,
    flags: q.confidence === 'low' ? ['ai_unsure'] : [],
  };
}

/**
 * Kiểm một tài liệu SVQF hoặc nhiều lô (mảng tài liệu) rồi gộp thành ImportPayload.
 * Phần cùng `key` (không có `key` thì cùng tiêu đề) được gộp, câu nối theo thứ tự lô.
 */
export function parseSvqf(input: unknown, options: SvqfParseOptions = {}): SvqfParseResult {
  const batches = (Array.isArray(input) ? input : [input]).map(deepNfc);
  const errors: FormatIssue[] = [];
  const empty = (): SvqfParseResult => ({ data: null, errors, warnings: [], notes: [] });

  if (batches.length === 0) {
    errors.push({ code: 'E_FORMAT', path: '', batch: null });
    return empty();
  }
  const total = batches.reduce<number>((n, b) => n + countQuestions(b), 0);
  if (total > L.questionsPerImport) {
    errors.push({
      code: 'E_LIMIT',
      path: '',
      batch: null,
      params: { count: total, max: L.questionsPerImport },
    });
    return empty();
  }

  const valid = batches.map((b, i) => validateBatch(b, i, errors));
  if (errors.length > 0) return empty();

  const sections: ImportSection[] = [];
  const notes: SvqfNote[] = [];
  const byKey = new Map<string, ImportSection>();
  const byTitle = new Map<string, ImportSection>();
  /** Phần có key tự sinh (lô chưa ghi key); lô sau ghi key cùng tiêu đề thì nhận key đó. */
  const autoKeyed = new Set<ImportSection>();
  let title: string | null = null;
  let language: string | null = null;

  for (const b of valid) {
    if (!b) continue;
    title ??= b.root.title || null;
    language ??= b.root.language || null;
    for (const { section, questions } of b.sections) {
      const explicitKey = section.key ? normalizeSectionKey(section.key) : '';
      const titleKey = normalizeForSearch(section.title);
      let target = explicitKey ? byKey.get(explicitKey) : byTitle.get(titleKey);
      if (!target && explicitKey) {
        const sameTitle = byTitle.get(titleKey);
        if (sameTitle && autoKeyed.has(sameTitle)) {
          byKey.delete(sameTitle.key);
          sameTitle.key = explicitKey;
          byKey.set(explicitKey, sameTitle);
          autoKeyed.delete(sameTitle);
          target = sameTitle;
        }
      }
      if (!target) {
        const key = explicitKey || uniqueSectionKey(section.title, byKey, sections.length);
        target = {
          key,
          title: section.title,
          description: section.description || null,
          questions: [],
        };
        sections.push(target);
        byKey.set(key, target);
        if (!explicitKey) autoKeyed.add(target);
        if (!byTitle.has(titleKey)) byTitle.set(titleKey, target);
      } else if (!target.description && section.description) {
        target.description = section.description;
      }
      const si = sections.indexOf(target);
      for (const q of questions) {
        if (q.note) {
          notes.push({
            path: pathToString(['sections', si, 'questions', target.questions.length, 'note']),
            text: q.note,
          });
        }
        target.questions.push(toImportQuestion(q));
      }
    }
  }

  if (sections.length > L.sections) {
    errors.push({
      code: 'E_LIMIT',
      path: 'sections',
      batch: null,
      params: { count: sections.length, max: L.sections },
    });
    return empty();
  }

  const data: ImportPayload = { title, language: language ?? 'vi', sections };
  const warnings = collectWarnings(data, options);
  // Câu trùng đề: gắn cờ 'duplicate' để admin duyệt (06 §4 `questions.flags`).
  for (const w of warnings) {
    if (w.code !== 'W_DUP_STEM') continue;
    const m = /^sections\[(\d+)\]\.questions\[(\d+)\]/.exec(w.path);
    const q = m ? data.sections[Number(m[1])]?.questions[Number(m[2])] : undefined;
    if (q && !q.flags.includes('duplicate')) q.flags.push('duplicate');
  }
  return { data, errors, warnings, notes };
}

/** Khoá tự sinh từ tiêu đề phần, không trùng khoá đã dùng (như parseSvqf). */
export function uniqueSectionKey(
  title: string,
  used: { has: (key: string) => boolean },
  index: number,
): string {
  const base = slugify(title, L.sectionKey) || `s${index + 1}`;
  if (!used.has(base)) return base;
  for (let i = 2; ; i++) {
    const suffix = `-${i}`;
    const key = base.slice(0, L.sectionKey - suffix.length).replace(/-+$/g, '') + suffix;
    if (!used.has(key)) return key;
  }
}

// ---- ImportPayload → SVQF (xuất / round-trip) -------------------------------------------

function questionToSvqf(q: ImportQuestion): SvqfQuestion {
  const letterOf = (id: string) => OPTION_LETTERS[q.options.findIndex((o) => o.id === id)] ?? '';
  const ids = Array.isArray(q.answer) ? q.answer : [q.answer];
  const choice = q.type === 'single' || q.type === 'multiple';
  // Thứ tự khoá như ví dụ 07 §1.1 cho file xuất dễ đọc.
  const doc: SvqfQuestion = {
    ...(q.number !== null ? { n: q.number } : {}),
    ...(q.type !== 'single' ? { type: q.type } : {}),
    stem: q.stem_md,
    ...(choice ? { options: q.options.map((o) => o.md) } : {}),
    answer:
      q.type === 'true_false'
        ? q.answer === 'a'
        : q.type === 'short_text'
          ? [...ids]
          : q.type === 'single'
            ? letterOf(String(q.answer))
            : ids.map(letterOf),
  };
  if (q.explanation_md) doc.explanation = q.explanation_md;
  if (q.lock_options) doc.lockOptions = true;
  if (q.tags.length > 0) doc.tags = [...q.tags];
  if (q.difficulty !== null) doc.difficulty = q.difficulty;
  if (q.source_ref) doc.source = q.source_ref;
  if (q.flags.includes('ai_unsure')) doc.confidence = 'low';
  return doc;
}

export function payloadToSvqf(payload: ImportPayload): SvqfDocument {
  return {
    format: SVQF_FORMAT,
    version: SVQF_VERSION,
    ...(payload.title ? { title: payload.title } : {}),
    language: payload.language,
    sections: payload.sections.map((s) => ({
      key: s.key,
      title: s.title,
      ...(s.description ? { description: s.description } : {}),
      questions: s.questions.map(questionToSvqf),
    })),
  };
}
