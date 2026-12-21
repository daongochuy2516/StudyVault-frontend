// Chuyển dữ liệu nhập chưa lưu qua lại với kiểu của trình soạn câu (P2-51) và trình làm quiz, để
// wizard dùng lại nguyên hai màn đó; sửa tự động và prompt sửa lỗi trên kết quả phân tích.
import { buildFixPrompt, type FixPrompt } from '../../../ai';
import type { QuestionInput } from '../../../api/quizzes';
import {
  DEFAULT_QUIZ_SETTINGS,
  QUESTION_TYPES,
  type ImportPayload,
  type ImportQuestion,
  type QuestionType,
  type QuizData,
  type QuizQuestion,
  type QuizSection,
} from '../../quiz/types';
import {
  OPTION_IDS,
  SVQF_LIMITS,
  TRUE_FALSE_OPTIONS,
  autoFixPayload,
  letterToOptionId,
  type FormatIssue,
} from '../../../formats';
import {
  isAutoFixable,
  isInformational,
  type Analysis,
  type ErrorRow,
  type QuestionRow,
} from './analyze';

const L = SVQF_LIMITS;

const record = (v: unknown): Record<string, unknown> | null =>
  v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;

const str = (v: unknown): string => (typeof v === 'string' ? v : '');

/** Phần giả cho trình soạn câu: id = key của phần. */
export function editorSection(key: string, title: string): QuizSection {
  return { id: key, key, title, description: null, sort_order: 0 };
}

/** Câu hợp lệ → QuizQuestion cho trình soạn. Câu chưa có số mang number 0 (ô số để trống). */
export function rowToQuizQuestion(row: QuestionRow): QuizQuestion {
  const q = row.question;
  return {
    id: row.qid,
    section_id: row.sectionKey,
    number: q.number ?? 0,
    type: q.type,
    stem_md: q.stem_md,
    options: q.options.map((o) => ({ ...o })),
    answer: Array.isArray(q.answer) ? [...q.answer] : q.answer,
    explanation_md: q.explanation_md,
    lock_options: q.lock_options,
    tags: [...q.tags],
    difficulty: q.difficulty,
    source_ref: q.source_ref,
    sort_order: 0,
    flags: [...q.flags],
  };
}

/** Câu thô bị lỗi → QuizQuestion gần đúng nhất để sửa trong trình soạn (phần sai thì bỏ / để trống). */
export function rawToQuizQuestion(row: ErrorRow): QuizQuestion {
  const r = record(row.raw) ?? {};
  const type: QuestionType = (QUESTION_TYPES as readonly unknown[]).includes(r.type)
    ? (r.type as QuestionType)
    : 'single';
  const choice = type === 'single' || type === 'multiple';
  let options = choice
    ? (Array.isArray(r.options) ? r.options : []).slice(0, L.maxOptions).map((o, i) => ({
        id: OPTION_IDS[i] ?? String(i),
        md: typeof o === 'string' ? o : o === null || o === undefined ? '' : JSON.stringify(o),
      }))
    : type === 'true_false'
      ? TRUE_FALSE_OPTIONS.map((o) => ({ ...o }))
      : [];
  if (choice) {
    while (options.length < L.minOptions) {
      options = [...options, { id: OPTION_IDS[options.length] ?? '', md: '' }];
    }
  }
  const letters = (Array.isArray(r.answer) ? r.answer : [r.answer])
    .map((a) => (typeof a === 'string' ? letterToOptionId(a) : null))
    .filter((id): id is string => id !== null && options.some((o) => o.id === id));
  let answer: string | string[];
  if (type === 'single') answer = letters[0] ?? '';
  else if (type === 'multiple') answer = letters;
  else if (type === 'true_false') {
    answer = r.answer === true || r.answer === 'true' ? 'a' : r.answer === false ? 'b' : '';
  } else {
    answer = (Array.isArray(r.answer) ? r.answer : [r.answer]).filter(
      (a): a is string => typeof a === 'string',
    );
  }
  const difficulty =
    r.difficulty === 1 || r.difficulty === 2 || r.difficulty === 3 ? r.difficulty : null;
  return {
    id: row.qid,
    section_id: row.sectionKey ?? '',
    number:
      typeof r.n === 'number' && Number.isInteger(r.n) && r.n >= 1 && r.n <= L.number ? r.n : 0,
    type,
    stem_md: str(r.stem),
    options,
    answer,
    explanation_md: str(r.explanation) || null,
    lock_options: r.lockOptions === true,
    tags: (Array.isArray(r.tags) ? r.tags : []).filter((x): x is string => typeof x === 'string'),
    difficulty,
    source_ref: str(r.source) || null,
    sort_order: 0,
    flags: r.confidence === 'low' ? ['ai_unsure'] : [],
  };
}

/** Kết quả trình soạn → câu nhập. */
export function inputToImportQuestion(input: QuestionInput): ImportQuestion {
  return {
    number: input.number ?? null,
    type: input.type ?? 'single',
    stem_md: input.stem_md ?? '',
    options: (input.options ?? []).map((o) => ({ ...o })),
    answer: input.answer ?? '',
    explanation_md: input.explanation_md ?? null,
    lock_options: input.lock_options ?? false,
    tags: [...(input.tags ?? [])],
    difficulty: input.difficulty ?? null,
    source_ref: input.source_ref ?? null,
    flags: [...(input.flags ?? [])],
  };
}

// ---- Sửa tự động ----------------------------------------------------------------------------

/**
 * Câu đổi khi chạy mọi bản sửa tự động (autoFixPayload: bỏ tiền tố, khoá thứ tự, bỏ số trùng, đổi dấu
 * công thức, bỏ dấu trích dẫn, thêm cách viết số).
 */
export function autoFixChanges(analysis: Analysis): { qid: string; question: ImportQuestion }[] {
  const payload = analysis.payload;
  if (!payload) return [];
  const fixed = autoFixPayload(payload, { answerKey: analysis.format === 'svaf' });
  const out: { qid: string; question: ImportQuestion }[] = [];
  for (const row of analysis.rows) {
    const before = payload.sections[row.si]?.questions[row.qi];
    const after = fixed.sections[row.si]?.questions[row.qi];
    if (before && after && JSON.stringify(before) !== JSON.stringify(after)) {
      out.push({ qid: row.qid, question: after });
    }
  }
  return out;
}

export function autoFixCount(analysis: Analysis): number {
  return analysis.warnings.filter((w) => isAutoFixable(w, analysis.format)).length;
}

/** Câu trùng số trong cùng phần: import_quiz từ chối cả lô (`number_conflict`), chặn bước Lưu. */
export function duplicateNumberCount(analysis: Analysis): number {
  return analysis.warnings.filter(
    (w) => w.code === 'W_NUMBER_GAP' && w.params?.reason === 'duplicate',
  ).length;
}

// ---- Prompt sửa lỗi -------------------------------------------------------------------------

/** Lỗi đưa vào prompt sửa lỗi: mọi E_*, kèm cảnh báo (trừ loại sửa tự động được) nếu muốn. */
export function fixPromptIssues(analysis: Analysis, includeWarnings: boolean): FormatIssue[] {
  if (!includeWarnings) return analysis.errors;
  return [
    ...analysis.errors,
    ...analysis.warnings.filter((w) => !isAutoFixable(w, analysis.format) && !isInformational(w)),
  ];
}

/** Chia lỗi thành các prompt liên tiếp (mỗi prompt tối đa 50 lỗi, phần còn lại gửi sau). */
export function fixPromptParts(analysis: Analysis, includeWarnings: boolean): FixPrompt[] {
  const ctx = { batches: analysis.blocks, payload: analysis.payload, format: analysis.format };
  const parts: FixPrompt[] = [];
  let rest = fixPromptIssues(analysis, includeWarnings);
  while (rest.length > 0 && parts.length < 100) {
    const part = buildFixPrompt(rest, ctx);
    parts.push(part);
    rest = part.remaining;
  }
  return parts;
}

// ---- Xem trước ------------------------------------------------------------------------------

export const PREVIEW_ITEM_ID = 'import-preview';

/** Dữ liệu chưa lưu → QuizData cho trình làm quiz; chỉ chế độ luyện tập. Câu chưa có số đánh tiếp. */
export function toPreviewQuiz(payload: ImportPayload): QuizData {
  const sections: QuizSection[] = payload.sections.map((s, si) => ({
    id: `s${si}`,
    key: s.key,
    title: s.title,
    description: s.description,
    sort_order: (si + 1) * 10,
  }));
  const questions: QuizQuestion[] = [];
  payload.sections.forEach((s, si) => {
    let max = 0;
    s.questions.forEach((q, qi) => {
      const number = q.number ?? max + 1;
      max = Math.max(max, number);
      questions.push({
        id: `q${si}-${qi}`,
        section_id: `s${si}`,
        number,
        type: q.type,
        stem_md: q.stem_md,
        options: q.options.map((o) => ({ ...o })),
        answer: Array.isArray(q.answer) ? [...q.answer] : q.answer,
        explanation_md: q.explanation_md,
        lock_options: q.lock_options,
        tags: [...q.tags],
        difficulty: q.difficulty,
        source_ref: q.source_ref,
        sort_order: (qi + 1) * 10,
        flags: [],
      });
    });
  });
  return {
    item_id: PREVIEW_ITEM_ID,
    language: payload.language,
    settings: { ...DEFAULT_QUIZ_SETTINGS, modes: ['practice'] },
    question_count: questions.length,
    updated_at: new Date(0).toISOString(),
    sections,
    questions,
  };
}
