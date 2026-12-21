// Cảnh báo khi nhập quiz (cho lưu, hiện để duyệt) và sửa tự động. Đặc tả: 07-content-formats.md §1.5.
// Chạy trên ImportPayload đã gộp, nên đường dẫn trỏ vào payload (`batch: null`).
import type { ImportPayload, ImportQuestion, QuizOption } from '../features/quiz/types';
import { normalizeForSearch } from '../lib/text';
import type { FormatIssue, IssueParams, WarningCode } from './issues';

export interface WarningOptions {
  /** Đề các câu đã có trong quiz (để bắt W_DUP_STEM với dữ liệu cũ). */
  existingStems?: readonly string[];
  /** Tên tệp đã có trong không gian; không truyền thì bỏ qua W_MISSING_ASSET. */
  assets?: Iterable<string>;
}

/** Tỉ lệ một chữ cái đáp án vượt ngưỡng này thì cảnh báo lệch. */
export const ANSWER_SKEW_RATIO = 0.6;
/** Số câu `single` tối thiểu để xét lệch đáp án. */
export const ANSWER_SKEW_MIN = 10;

const LETTERS = 'ABCDEFGHIJ';

function warn(code: WarningCode, path: string, params?: IssueParams): FormatIssue {
  return params ? { code, path, batch: null, params } : { code, path, batch: null };
}

const qPath = (si: number, qi: number) => `sections[${si}].questions[${qi}]`;

// ---- W_PREFIX --------------------------------------------------------------------------

/** Tiền tố đúng chữ cái của vị trí: "A.", "b)", "C:", "d/", "(A)". Không bắt "C.Mác" ở vị trí A. */
function prefixRe(index: number): RegExp | null {
  const l = LETTERS[index];
  if (!l) return null;
  return new RegExp(`^\\s*(?:\\(\\s*${l}\\s*\\)|${l}\\s*[.):/])\\s*`, 'i');
}

function prefixedIndexes(options: readonly QuizOption[]): number[] {
  const hits: number[] = [];
  options.forEach((o, i) => {
    const re = prefixRe(i);
    if (re && re.test(o.md) && o.md.replace(re, '').trim() !== '') hits.push(i);
  });
  return hits;
}

/** Câu bị coi là còn tiền tố khi ≥ 2 phương án và ≥ một nửa số phương án mang đúng chữ cái vị trí của mình. */
export function hasOptionPrefixes(options: readonly QuizOption[]): boolean {
  const hits = prefixedIndexes(options).length;
  return hits >= 2 && hits * 2 >= options.length;
}

/** Bỏ tiền tố "A." … khỏi các phương án (chỉ khi `hasOptionPrefixes`). */
export function stripOptionPrefixes(options: readonly QuizOption[]): QuizOption[] {
  if (!hasOptionPrefixes(options)) return options.map((o) => ({ ...o }));
  return options.map((o, i) => {
    const re = prefixRe(i);
    const stripped = re ? o.md.replace(re, '').trim() : o.md;
    return { ...o, md: stripped === '' ? o.md : stripped };
  });
}

// ---- W_LOCK_SUGGEST --------------------------------------------------------------------

// So trên chuỗi đã bỏ dấu, chữ thường.
const L = '[a-j]';
const LOCK_PATTERNS: readonly RegExp[] = [
  /\btat ca\s+(cac\s+)?(dap an|phuong an|y|cau|lua chon)\b/, // (bao gồm) tất cả các đáp án / ý trên
  /\btat ca\s+(deu|dung|sai)\b/, // tất cả đều đúng
  /^\W*tat ca\W*$/, // "Tất cả"
  new RegExp(`\\bca\\s+${L}(\\s*,\\s*${L})*\\s*(va|&|,)\\s*${L}\\b`), // cả A và B, cả A, B và C
  new RegExp(`^\\s*${L}(\\s*,\\s*${L})*\\s*(va|&)\\s*${L}\\s*(deu\\s+)?(dung|sai)\\b`), // A và B đều đúng
  // cả hai / cả ba phương án (trên): chỉ khi phương án mở đầu bằng "cả hai…", hoặc nói rõ là nói về
  // các phương án. "… ở cả ba đề" giữa câu không tính.
  /^\W*ca\s+(hai|ba|bon|2|3|4)\b/,
  /\bca\s+(hai|ba|bon|2|3|4)\s+(phuong an|dap an|y|cau|lua chon)\b/,
  /\bkhong\s+co\s+(phuong an|dap an|cau|y)\b/, // không có đáp án nào đúng
  /\b(cac|nhung)\s+(phuong an|dap an|cau|y)\s+tren\b/, // các đáp án trên đều đúng
  /\b(deu\s+)?(dung|sai)\s+het\b/, // đúng hết
  /\b(all|none|both|neither) of the above\b/,
  new RegExp(`\\bboth\\s+${L}\\s+and\\s+${L}\\b`),
];

/** Phương án kiểu "Tất cả đều đúng", "Cả A và B", "Không có đáp án nào đúng" → nên khoá thứ tự. */
export function suggestsLock(options: readonly QuizOption[]): boolean {
  return options.some((o) => {
    const f = normalizeForSearch(o.md);
    return LOCK_PATTERNS.some((re) => re.test(f));
  });
}

// ---- Tài nguyên `asset:` ---------------------------------------------------------------

const ASSET_RE = /(?<![A-Za-z0-9_-])asset:([^\s()"'<>[\]]+)/g;

/** Tên tệp sau `asset:`; bỏ dấu câu dính cuối ("xem asset:hinh-1.png."). */
export function assetRefs(markdown: string): string[] {
  return [...markdown.matchAll(ASSET_RE)]
    .map((m) => (m[1] ?? '').replace(/[.,;:!?]+$/, ''))
    .filter((s) => s !== '');
}

// ---- Thu thập cảnh báo ------------------------------------------------------------------

function answerIndex(q: ImportQuestion): number {
  return typeof q.answer === 'string' ? q.options.findIndex((o) => o.id === q.answer) : -1;
}

export function collectWarnings(
  payload: ImportPayload,
  options: WarningOptions = {},
): FormatIssue[] {
  const out: FormatIssue[] = [];
  const existing = new Set((options.existingStems ?? []).map(normalizeForSearch));
  const assets = options.assets ? new Set(options.assets) : null;
  const stems = new Map<string, { si: number; qi: number }>();
  const letterCounts = new Array<number>(LETTERS.length).fill(0);
  let singles = 0;

  payload.sections.forEach((section, si) => {
    const numbers = new Set<number>();
    let prev: number | null = null;

    section.questions.forEach((q, qi) => {
      const base = qPath(si, qi);

      // W_DUP_STEM
      const stemKey = normalizeForSearch(q.stem_md);
      const first = stems.get(stemKey);
      if (first) {
        out.push(
          warn('W_DUP_STEM', `${base}.stem`, {
            section: first.si + 1,
            question: first.qi + 1,
          }),
        );
      } else {
        stems.set(stemKey, { si, qi });
        if (existing.has(stemKey)) out.push(warn('W_DUP_STEM', `${base}.stem`, { existing: true }));
      }

      // W_DUP_OPTION
      const seen = new Map<string, number>();
      q.options.forEach((o, oi) => {
        const k = normalizeForSearch(o.md);
        const other = seen.get(k);
        if (other !== undefined) {
          out.push(warn('W_DUP_OPTION', `${base}.options[${oi}]`, { other: other + 1 }));
        } else seen.set(k, oi);
      });

      // W_NUMBER_GAP
      if (q.number !== null) {
        if (numbers.has(q.number)) {
          out.push(warn('W_NUMBER_GAP', `${base}.n`, { reason: 'duplicate', n: q.number }));
        } else if (prev !== null && q.number !== prev + 1) {
          out.push(
            warn('W_NUMBER_GAP', `${base}.n`, { reason: 'gap', n: q.number, expected: prev + 1 }),
          );
        }
        numbers.add(q.number);
        prev = q.number;
      }

      // W_PREFIX
      if (hasOptionPrefixes(q.options)) {
        out.push(warn('W_PREFIX', `${base}.options`, { count: prefixedIndexes(q.options).length }));
      }

      // W_LOW_CONFIDENCE
      if (q.flags.includes('ai_unsure')) out.push(warn('W_LOW_CONFIDENCE', `${base}.confidence`));

      // W_LOCK_SUGGEST
      if (
        !q.lock_options &&
        (q.type === 'single' || q.type === 'multiple') &&
        suggestsLock(q.options)
      ) {
        out.push(warn('W_LOCK_SUGGEST', `${base}.lockOptions`));
      }

      // W_MISSING_ASSET
      if (assets) {
        const fields: [string, string | null][] = [
          ['stem', q.stem_md],
          ...q.options.map((o, oi): [string, string] => [`options[${oi}]`, o.md]),
          ['explanation', q.explanation_md],
        ];
        for (const [field, md] of fields) {
          if (!md) continue;
          for (const name of new Set(assetRefs(md))) {
            if (!assets.has(name)) out.push(warn('W_MISSING_ASSET', `${base}.${field}`, { name }));
          }
        }
      }

      // Đếm cho W_ANSWER_SKEW
      if (q.type === 'single') {
        const ai = answerIndex(q);
        if (ai >= 0 && ai < LETTERS.length) {
          singles++;
          letterCounts[ai] = (letterCounts[ai] ?? 0) + 1;
        }
      }
    });
  });

  // W_ANSWER_SKEW
  if (singles >= ANSWER_SKEW_MIN) {
    const max = Math.max(...letterCounts);
    if (max / singles > ANSWER_SKEW_RATIO) {
      const letter = LETTERS[letterCounts.indexOf(max)] ?? '';
      out.push(
        warn('W_ANSWER_SKEW', '', {
          letter,
          count: max,
          total: singles,
          percent: Math.round((max / singles) * 100),
        }),
      );
    }
  }
  return out;
}

// ---- Sửa tự động -------------------------------------------------------------------------

function mapQuestions(
  payload: ImportPayload,
  fn: (q: ImportQuestion) => ImportQuestion,
): ImportPayload {
  return {
    ...payload,
    sections: payload.sections.map((s) => ({ ...s, questions: s.questions.map(fn) })),
  };
}

/** Sửa mọi W_PREFIX: bỏ tiền tố "A." … khỏi phương án. Trả payload mới. */
export function fixOptionPrefixes(payload: ImportPayload): ImportPayload {
  return mapQuestions(payload, (q) =>
    hasOptionPrefixes(q.options) ? { ...q, options: stripOptionPrefixes(q.options) } : q,
  );
}

/**
 * Bỏ số của câu trùng `n` trong cùng phần (giữ câu đầu), để import_quiz tự đánh số tiếp.
 * import_quiz từ chối cả lô (`number_conflict`) khi một phần có hai câu cùng số. Trả payload mới.
 */
export function fixDuplicateNumbers(payload: ImportPayload): ImportPayload {
  return {
    ...payload,
    sections: payload.sections.map((s) => {
      const seen = new Set<number>();
      return {
        ...s,
        questions: s.questions.map((q) => {
          if (q.number === null) return q;
          if (seen.has(q.number)) return { ...q, number: null };
          seen.add(q.number);
          return q;
        }),
      };
    }),
  };
}

/** Sửa mọi W_LOCK_SUGGEST: bật `lock_options`. Trả payload mới. */
export function fixLockSuggestions(payload: ImportPayload): ImportPayload {
  return mapQuestions(payload, (q) =>
    !q.lock_options && (q.type === 'single' || q.type === 'multiple') && suggestsLock(q.options)
      ? { ...q, lock_options: true }
      : q,
  );
}
