// Cảnh báo khi nhập quiz (cho lưu, hiện để duyệt) và sửa tự động. Đặc tả: 07-content-formats.md §1.5.
// Chạy trên ImportPayload đã gộp, nên đường dẫn trỏ vào payload (`batch: null`).
import type { ImportPayload, ImportQuestion, QuizOption } from '../features/quiz/types';
import { normalizeForSearch } from '../lib/text';
import type { BatchRepair } from './extractJson';
import type { FormatIssue, IssueParams, WarningCode } from './issues';
import {
  ASSET_NAME_MAX,
  ASSET_NAME_RE,
  extractAssetRefs,
  replaceAssetRefs,
  scanLines,
  stripInlineCode,
} from './markdownScan';

export interface WarningOptions {
  /** Đề các câu đã có trong quiz (để bắt W_DUP_STEM với dữ liệu cũ). */
  existingStems?: readonly string[];
  /** Tên tệp đã có trong không gian; không truyền thì bỏ qua W_MISSING_ASSET. */
  assets?: Iterable<string>;
  /**
   * Bảng đáp án SVAF (đề giả "Câu N", phương án A, B…): bỏ W_DUP_STEM, W_DUP_OPTION, W_PREFIX,
   * W_LOCK_SUGGEST (luôn đúng với đề giả) và không gắn cờ 'duplicate'.
   */
  answerKey?: boolean;
  /**
   * Quiz đích là quiz kín (không cho luyện tập, D-51) và `sharedAssets` = tên ảnh dùng chung (`_shared`)
   * của không gian: ảnh chỉ nằm trong lời giải mà là ảnh dùng chung thì ai xem được không gian cũng ký
   * được trước khi nộp → W_SHARED_EXPLANATION_ASSET (D-52, rủi ro E-R5).
   */
  secretQuiz?: boolean;
  sharedAssets?: Iterable<string>;
}

/** Tỉ lệ một chữ cái đáp án vượt ngưỡng này thì cảnh báo lệch. */
export const ANSWER_SKEW_RATIO = 0.6;
/** Số câu `single` tối thiểu để xét lệch đáp án. */
export const ANSWER_SKEW_MIN = 10;

const LETTERS = 'ABCDEFGHIJ';
/** Như SVQF_LIMITS.shortTextAnswers (svqf.ts import warnings.ts nên không import ngược). */
const SHORT_TEXT_ANSWERS_MAX = 20;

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

/**
 * Tên tệp sau `asset:` (không trùng, theo thứ tự xuất hiện), bỏ qua code fence và code inline, bỏ dấu
 * câu dính cuối ("xem asset:hinh-1.png."). Cùng bộ dò với SVLF (markdownScan.ts).
 */
export function assetRefs(markdown: string): string[] {
  return extractAssetRefs(markdown);
}

/** Tên asset hợp lệ (khớp check `assets.name` ở 009). */
export function isValidAssetName(name: string): boolean {
  return ASSET_NAME_RE.test(name) && name.length <= ASSET_NAME_MAX;
}

export interface QuizAssetRefOptions {
  /**
   * true: cả ảnh trong lời giải. false (mặc định): chỉ ảnh của đề và phương án, là ảnh được ký trước
   * khi nộp bài thi (D-52: ảnh chỉ nằm trong lời giải là dữ liệu đáp án).
   */
  includeExplanation?: boolean;
}

/** Ảnh một câu dùng (không trùng): đề + phương án, thêm lời giải khi `includeExplanation`. */
export function quizAssetRefs(
  q: Pick<ImportQuestion, 'stem_md' | 'options' | 'explanation_md'>,
  options: QuizAssetRefOptions = {},
): string[] {
  const out = new Set<string>(assetRefs(q.stem_md));
  for (const o of q.options) for (const n of assetRefs(o.md)) out.add(n);
  if (options.includeExplanation && q.explanation_md) {
    for (const n of assetRefs(q.explanation_md)) out.add(n);
  }
  return [...out];
}

/** Ảnh chỉ có trong lời giải (không có trong đề / phương án): chỉ mở sau khi nộp, khi công tắc bật. */
export function explanationOnlyAssetRefs(
  q: Pick<ImportQuestion, 'stem_md' | 'options' | 'explanation_md'>,
): string[] {
  if (!q.explanation_md) return [];
  const visible = new Set(quizAssetRefs(q));
  return assetRefs(q.explanation_md).filter((n) => !visible.has(n));
}

/** Các trường Markdown của câu: [đường dẫn trường, nội dung]. */
function markdownFields(q: ImportQuestion): [string, string][] {
  const out: [string, string][] = [['stem', q.stem_md]];
  q.options.forEach((o, oi) => out.push([`options[${oi}]`, o.md]));
  if (q.explanation_md) out.push(['explanation', q.explanation_md]);
  return out;
}

/**
 * Đổi tên ảnh trong đề, phương án, lời giải theo bảng `map` (tên cũ → tên mới), bỏ qua code. Dùng khi
 * tên đã có ở mục khác trong không gian (asset là duy nhất theo không gian + tên, rủi ro E-R15). Trả
 * payload mới.
 */
export function renameQuizAssets(
  payload: ImportPayload,
  map: ReadonlyMap<string, string> | Readonly<Record<string, string>>,
): ImportPayload {
  const rename = (md: string) => replaceAssetRefs(md, map);
  return mapQuestions(payload, (q) => ({
    ...q,
    stem_md: rename(q.stem_md),
    options: q.options.map((o) => ({ ...o, md: rename(o.md) })),
    explanation_md: q.explanation_md === null ? null : rename(q.explanation_md),
  }));
}

// ---- Markdown ngoài code ---------------------------------------------------------------------

/**
 * Bản sao cùng độ dài của `md` với code fence (cả dòng rào) và code inline thay bằng khoảng trắng,
 * để regex không bắt nhầm trong code mà vị trí vẫn khớp bản gốc.
 */
function maskCode(md: string): string {
  return scanLines(md)
    .map((line) =>
      line.kind === 'text' ? stripInlineCode(line.text) : ' '.repeat(line.text.length),
    )
    .join('\n');
}

/**
 * Thay các đoạn khớp `re` (dò trên bản đã che code, vị trí khớp bản gốc) bằng `fn(đoạn gốc)`; trả
 * nguyên chuỗi nếu không có đoạn nào.
 */
function replaceOutsideCode(md: string, re: RegExp, fn: (match: string) => string): string {
  let out = '';
  let last = 0;
  // matchAll chép cả lastIndex của regex: `.test()` trước đó (regex /g dùng chung) làm bỏ sót đoạn đầu.
  re.lastIndex = 0;
  for (const m of maskCode(md).matchAll(re)) {
    const start = m.index ?? 0;
    out += md.slice(last, start) + fn(md.slice(start, start + m[0].length));
    last = start + m[0].length;
  }
  return last === 0 ? md : out + md.slice(last);
}

// ---- W_MATH_DELIM: \( \) và \[ \] ------------------------------------------------------------

// Dấu mở không đứng sau `\` (tránh `\\(`); `\( … \)` trên một dòng, `\[ … \]` có thể nhiều dòng.
const INLINE_DELIM_RE = /(?<!\\)\\\(([^\n]+?)(?<!\\)\\\)/g;
const DISPLAY_DELIM_RE = /(?<!\\)\\\[([\s\S]+?)(?<!\\)\\\]/g;

/** Markdown có công thức viết bằng `\( \)` / `\[ \]` ngoài code (KaTeX của web chỉ đọc `$`, `$$`). */
export function hasMathDelimiters(md: string): boolean {
  if (!md.includes('\\(') && !md.includes('\\[')) return false;
  const masked = maskCode(md);
  INLINE_DELIM_RE.lastIndex = 0;
  DISPLAY_DELIM_RE.lastIndex = 0;
  return INLINE_DELIM_RE.test(masked) || DISPLAY_DELIM_RE.test(masked);
}

/** `\(x\)` → `$x$`, `\[x\]` → `$$x$$`, bỏ qua code. Dùng chung cho bài học (SVLF). */
export function fixMathDelimitersMd(md: string): string {
  if (!md.includes('\\(') && !md.includes('\\[')) return md;
  // Đoạn khớp = dấu mở 2 ký tự + nội dung + dấu đóng 2 ký tự.
  const display = replaceOutsideCode(md, DISPLAY_DELIM_RE, (m) => {
    const raw = m.slice(2, -2);
    const inner = raw.trim();
    return raw.includes('\n') ? `$$\n${inner}\n$$` : `$$${inner}$$`;
  });
  return replaceOutsideCode(display, INLINE_DELIM_RE, (m) => `$${m.slice(2, -2).trim()}$`);
}

// ---- W_AI_ARTIFACT: dấu trích dẫn của giao diện chat ----------------------------------------

const AI_ARTIFACT_RE =
  /【[^】\n]{1,40}】|\[cite(?:_start|_end)?(?::[^\]\n]{0,40})?\]|:contentReference\[oaicite:\d+\]\{index=\d+\}/g;

/** Có dấu trích dẫn sót lại từ giao diện chat (【4:0†nguồn】, [cite: 3], :contentReference[oaicite:1]{index=1}). */
export function hasAiArtifacts(md: string): boolean {
  AI_ARTIFACT_RE.lastIndex = 0;
  return AI_ARTIFACT_RE.test(maskCode(md));
}

/** Bỏ dấu trích dẫn (ngoài code) và khoảng trắng thừa nó để lại. Dùng chung cho bài học (SVLF). */
export function stripAiArtifactsMd(md: string): string {
  if (!hasAiArtifacts(md)) return md;
  const stripped = replaceOutsideCode(md, AI_ARTIFACT_RE, () => '');
  return stripped
    .split('\n')
    .map((line) =>
      line
        .replace(/(\S)[ \t]{2,}(?=\S)/g, '$1 ')
        .replace(/[ \t]+([.,;:!?])/g, '$1')
        .trimEnd(),
    )
    .join('\n')
    .trim();
}

// ---- W_NUMERIC_VARIANT: "0,5" và "0.5" ------------------------------------------------------

const DECIMAL_RE = /^([+-]?)(\d+)([.,])(\d+)$/;

/**
 * Cách viết còn thiếu của một số thập phân ("0,5" → "0.5"), null nếu không phải số thập phân. Không
 * đụng số có đúng 3 chữ số sau dấu khi phần nguyên khác 0 ("1.000", "12,500": có thể là phân cách
 * hàng nghìn). Chấm điểm không coi "0,5" = "0.5" (giữ khớp bộ mẫu chấm 013) nên phải liệt kê cả hai.
 */
export function numericVariant(answer: string): string | null {
  const m = DECIMAL_RE.exec(answer.trim());
  if (!m) return null;
  const [, sign = '', int = '', sep = '', frac = ''] = m;
  if (frac.length === 3 && !/^0+$/.test(int)) return null;
  return `${sign}${int}${sep === '.' ? ',' : '.'}${frac}`;
}

/** Cách viết còn thiếu của các đáp án short_text (theo thứ tự, không trùng). */
function missingNumericVariants(answers: readonly string[]): { answer: string; variant: string }[] {
  const have = new Set(answers.map((a) => a.trim()));
  const out: { answer: string; variant: string }[] = [];
  for (const a of answers) {
    const variant = numericVariant(a);
    if (variant !== null && !have.has(variant)) {
      have.add(variant);
      out.push({ answer: a.trim(), variant });
    }
  }
  return out;
}

// ---- W_LATEX_ESCAPE ---------------------------------------------------------------------

/**
 * Mỗi khối JSON có dấu `\` của LaTeX đã được tự sửa trước khi parse (extractJson `repairs`) → một
 * cảnh báo W_LATEX_ESCAPE (`batch` = khối, `path` ''), nhắc người soạn xem lại công thức ở bước xem trước.
 */
export function latexRepairWarnings(repairs: readonly BatchRepair[]): FormatIssue[] {
  return repairs.map((r) => ({
    code: 'W_LATEX_ESCAPE',
    path: '',
    batch: r.batch,
    params: { seq: r.seq, line: r.line, count: r.count },
  }));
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
  const key = options.answerKey === true;
  const shared = options.secretQuiz && options.sharedAssets ? new Set(options.sharedAssets) : null;
  const stems = new Map<string, { si: number; qi: number }>();
  const letterCounts = new Array<number>(LETTERS.length).fill(0);
  let singles = 0;

  payload.sections.forEach((section, si) => {
    const numbers = new Set<number>();
    let prev: number | null = null;

    section.questions.forEach((q, qi) => {
      const base = qPath(si, qi);

      // W_DUP_STEM (bảng đáp án: đề giả "Câu N" luôn khác nhau theo phần, bỏ qua)
      const stemKey = normalizeForSearch(q.stem_md);
      const first = key ? undefined : stems.get(stemKey);
      if (key) {
        // không xét
      } else if (first) {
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
      if (!key)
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
      if (!key && hasOptionPrefixes(q.options)) {
        out.push(warn('W_PREFIX', `${base}.options`, { count: prefixedIndexes(q.options).length }));
      }

      // W_LOW_CONFIDENCE
      if (q.flags.includes('ai_unsure')) out.push(warn('W_LOW_CONFIDENCE', `${base}.confidence`));

      // W_LOCK_SUGGEST
      if (
        !key &&
        !q.lock_options &&
        (q.type === 'single' || q.type === 'multiple') &&
        suggestsLock(q.options)
      ) {
        out.push(warn('W_LOCK_SUGGEST', `${base}.lockOptions`));
      }

      // Theo từng trường Markdown: W_ASSET_NAME, W_MISSING_ASSET, W_MATH_DELIM, W_AI_ARTIFACT
      for (const [field, md] of markdownFields(q)) {
        if (!md) continue;
        for (const name of assetRefs(md)) {
          if (!isValidAssetName(name)) {
            out.push(warn('W_ASSET_NAME', `${base}.${field}`, { name }));
          } else if (assets && !assets.has(name)) {
            out.push(warn('W_MISSING_ASSET', `${base}.${field}`, { name }));
          }
        }
        if (hasMathDelimiters(md)) out.push(warn('W_MATH_DELIM', `${base}.${field}`));
        if (hasAiArtifacts(md)) out.push(warn('W_AI_ARTIFACT', `${base}.${field}`));
      }

      // W_SHARED_EXPLANATION_ASSET
      if (shared) {
        for (const name of explanationOnlyAssetRefs(q)) {
          if (shared.has(name)) {
            out.push(warn('W_SHARED_EXPLANATION_ASSET', `${base}.explanation`, { name }));
          }
        }
      }

      // W_NUMERIC_VARIANT: chỉ báo những cách viết còn chỗ thêm (như fixNumericVariants), để danh
      // sách đã đủ SHORT_TEXT_ANSWERS_MAX đáp án không hiện cảnh báo mà "Sửa tự động" không làm gì.
      if (q.type === 'short_text' && Array.isArray(q.answer)) {
        const room = Math.max(0, SHORT_TEXT_ANSWERS_MAX - q.answer.length);
        for (const { answer, variant } of missingNumericVariants(q.answer).slice(0, room)) {
          out.push(warn('W_NUMERIC_VARIANT', `${base}.answer`, { answer, variant }));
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

/** Áp `fn` lên đề, phương án và lời giải của mọi câu (giữ nguyên đối tượng khi không đổi). */
function mapMarkdown(payload: ImportPayload, fn: (md: string) => string): ImportPayload {
  return mapQuestions(payload, (q) => {
    const stem = fn(q.stem_md);
    const options = q.options.map((o) => {
      const md = fn(o.md);
      return md === o.md ? o : { ...o, md };
    });
    const explanation = q.explanation_md === null ? null : fn(q.explanation_md);
    if (
      stem === q.stem_md &&
      explanation === q.explanation_md &&
      options.every((o, i) => o === q.options[i])
    ) {
      return q;
    }
    return { ...q, stem_md: stem, options, explanation_md: explanation };
  });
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

/** Sửa mọi W_MATH_DELIM: `\\( \\)` → `$ $`, `\\[ \\]` → `$$ $$` trong đề, phương án, lời giải. */
export function fixMathDelimiters(payload: ImportPayload): ImportPayload {
  return mapMarkdown(payload, fixMathDelimitersMd);
}

/** Sửa mọi W_AI_ARTIFACT: bỏ dấu trích dẫn của giao diện chat. */
export function stripAiArtifacts(payload: ImportPayload): ImportPayload {
  return mapMarkdown(payload, stripAiArtifactsMd);
}

/**
 * Sửa mọi W_NUMERIC_VARIANT: thêm cách viết còn thiếu ("0,5" ↔ "0.5") vào đáp án short_text, không
 * vượt SVQF_LIMITS.shortTextAnswers (20) đáp án.
 */
export function fixNumericVariants(payload: ImportPayload): ImportPayload {
  return mapQuestions(payload, (q) => {
    if (q.type !== 'short_text' || !Array.isArray(q.answer)) return q;
    const missing = missingNumericVariants(q.answer);
    if (missing.length === 0) return q;
    const room = Math.max(0, SHORT_TEXT_ANSWERS_MAX - q.answer.length);
    if (room === 0) return q;
    return { ...q, answer: [...q.answer, ...missing.slice(0, room).map((m) => m.variant)] };
  });
}

/**
 * Mọi bản sửa tự động (nút "Sửa tự động" của wizard): bỏ tiền tố, khoá thứ tự, bỏ số trùng, đổi dấu
 * công thức, bỏ dấu trích dẫn, thêm cách viết số. Trả payload mới.
 * `answerKey`: bảng đáp án SVAF, giữ nguyên số câu trùng (số là thứ nối đáp án với câu in trên đề;
 * bỏ số thì import_quiz đánh số khác và đáp án lệch câu).
 */
export function autoFixPayload(
  payload: ImportPayload,
  options: { answerKey?: boolean } = {},
): ImportPayload {
  const numbered = options.answerKey === true ? payload : fixDuplicateNumbers(payload);
  return fixNumericVariants(
    stripAiArtifacts(fixMathDelimiters(fixLockSuggestions(fixOptionPrefixes(numbered)))),
  );
}

/** Sửa mọi W_LOCK_SUGGEST: bật `lock_options`. Trả payload mới. */
export function fixLockSuggestions(payload: ImportPayload): ImportPayload {
  return mapQuestions(payload, (q) =>
    !q.lock_options && (q.type === 'single' || q.type === 'multiple') && suggestsLock(q.options)
      ? { ...q, lock_options: true }
      : q,
  );
}
